import type { Server } from 'node:http';
import { Logger } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { ThrottlerModule } from '@nestjs/throttler';
import request from 'supertest';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { type AskOptions, AnswersService } from '../src/answers/answers.service.js';
import { readPartialAnswer } from '../src/answers/partial-answer.js';
import { NOT_ENGLISH_ANSWER } from '../src/answers/prompt.js';
import { ChatController } from '../src/chat/chat.controller.js';
import { QUESTION_LIMIT } from '../src/chat/chat.module.js';
import { ChatService } from '../src/chat/chat.service.js';
import { isMostlyLatin } from '../src/chat/latin-script.js';
import { QuestionRewriterService } from '../src/chat/question-rewriter.service.js';
import { ClaudeClient } from '../src/claude/claude.client.js';
import { ENV } from '../src/config/config.module.js';
import { loadEnv } from '../src/config/env.js';
import { EmbeddingsService } from '../src/embeddings/embeddings.service.js';
import { configureHttp } from '../src/http/configure-http.js';
import { UserFacingError } from '../src/user-facing-error.js';

const env = loadEnv({ POSTGRES_USER: 'u', POSTGRES_PASSWORD: 'p', POSTGRES_DB: 'd' });
const history = [
  { role: 'user', content: 'Who was arrested?' },
  { role: 'assistant', content: 'Colonel Moran.' },
];
const answer = { text: 'He ran.', citations: [], rejectedCitations: 0 };
const claude = { ask: vi.fn() };
const answers = {
  ask: vi.fn<(question: string, options: AskOptions) => Promise<typeof answer>>(),
};
let app: NestExpressApplication<Server>;

beforeEach(async () => {
  vi.spyOn(Logger.prototype, 'error').mockReturnValue();
  answers.ask.mockImplementation((_question, { onText }) => {
    for (const text of ['', 'He', 'He', 'He ran.']) onText?.(text);
    return Promise.resolve(answer);
  });
  claude.ask.mockResolvedValue({ reply: { question: ' Whom did Moran kill? ' }, usage: {} });
  const module = await Test.createTestingModule({
    imports: [ThrottlerModule.forRoot([QUESTION_LIMIT])],
    controllers: [ChatController],
    providers: [
      ChatService,
      QuestionRewriterService,
      { provide: ENV, useValue: env },
      { provide: ClaudeClient, useValue: claude },
      { provide: AnswersService, useValue: answers },
      { provide: EmbeddingsService, useValue: { assertFullyEmbedded: () => Promise.resolve() } },
    ],
  }).compile();
  app = module.createNestApplication<NestExpressApplication<Server>>({ bodyParser: false });
  configureHttp(app);
  await app.init();
});
afterEach(async () => {
  await app.close();
  vi.restoreAllMocks();
  claude.ask.mockReset();
  answers.ask.mockReset();
});

const post = (body: object) => request(app.getHttpServer()).post('/chat').send(body);
const events = (text: string) =>
  [...text.matchAll(/^data: (.*)$/gm)].map(([, json]) => JSON.parse(json ?? '') as unknown);

it('streams the new part of the answer and ends with the checked result', async () => {
  const response = await post({ question: ' Who ran? ' }).expect(200);
  expect(response.headers['content-type']).toContain('text/event-stream');
  expect(events(response.text)).toEqual([
    { type: 'delta', text: 'He' },
    { type: 'delta', text: ' ran.' },
    { type: 'done', ...answer },
  ]);
  // The first question of a conversation needs no rewriting.
  expect(claude.ask).not.toHaveBeenCalled();
  expect(answers.ask.mock.lastCall?.[0]).toBe('Who ran?');
});

it('rewrites a follow-up before the search', async () => {
  const response = await post({ question: 'Whom did he kill?', history });
  expect(events(response.text)[0]).toEqual({ type: 'rewritten', question: 'Whom did Moran kill?' });
  expect(answers.ask.mock.lastCall?.[0]).toBe('Whom did Moran kill?');
  const { prompt } = claude.ask.mock.lastCall?.[0] as { prompt: string };
  expect(prompt).toMatch(/Watson: Colonel Moran\.[^]*Whom did he kill\?/);
});

it('asks for English without a paid request', async () => {
  const response = await post({ question: 'Где Холмс хранит табак?', history });
  expect(events(response.text)).toEqual([
    { type: 'done', text: NOT_ENGLISH_ANSWER, citations: [], rejectedCitations: 0 },
  ]);
  expect(claude.ask).not.toHaveBeenCalled();
  expect(answers.ask).not.toHaveBeenCalled();
});

it.each([
  ['Who is Irène Adler?', true],
  ['What does "Рахе" mean on the wall?', true],
  ['221?', true],
  ['Кто такой Holmes?', false],
])('checks the script of %s', (question, expected) => {
  expect(isMostlyLatin(question)).toBe(expected);
});

it('keeps the question when the rewrite was filtered', async () => {
  claude.ask.mockResolvedValue({ reply: null, usage: {} });
  const response = await post({ question: 'Whom?', history });
  expect(events(response.text)[0]).toMatchObject({ type: 'delta' });
  expect(answers.ask.mock.lastCall?.[0]).toBe('Whom?');
});

it('explains known errors and hides the details of others', async () => {
  answers.ask.mockRejectedValueOnce(new UserFacingError('No key.'));
  expect(events((await post({ question: 'x' })).text)).toEqual([
    { type: 'error', message: 'No key.' },
  ]);
  answers.ask.mockRejectedValueOnce(new Error('password=secret'));
  expect((await post({ question: 'x' })).text).not.toContain('secret');
});

it('rejects invalid requests before the stream starts', async () => {
  for (const body of [
    {},
    { question: ' ' },
    { question: 'x'.repeat(1001) },
    { question: 'x', history: [{ role: 'system', content: 'x' }] },
    { question: 'x', history: Array(7).fill(history[0]) },
  ]) {
    await post(body).expect(400);
  }
  expect(answers.ask).not.toHaveBeenCalled();
});

it('answers only pages of this computer', async () => {
  const body = { question: 'Who ran?' };
  await post(body).set('Origin', 'https://evil.example').expect(403);
  await post(body).set('Origin', 'null').expect(403);
  await post(body).set('Origin', 'http://localhost.evil.example').expect(403);
  await post(body).set('Host', 'evil.example:3000').expect(403);
  // An HTML form, which a browser sends to any website without asking.
  await post(body).type('form').expect(400);
  expect(answers.ask).not.toHaveBeenCalled();

  await post(body).set('Origin', 'http://localhost:5173').set('Host', 'api:3000').expect(200);
});

it('limits the number of questions in a minute', async () => {
  for (let i = 0; i < QUESTION_LIMIT.limit; i++) await post({ question: 'Who ran?' }).expect(200);
  await post({ question: 'Who ran?' }).expect(429);
  expect(answers.ask).toHaveBeenCalledTimes(QUESTION_LIMIT.limit);
});

it('stops the paid request when the reader leaves', async () => {
  const started = Promise.withResolvers<AbortSignal>();
  answers.ask.mockImplementation((_question, { signal }) => {
    started.resolve(signal!);
    return new Promise(() => {});
  });
  const pending = post({ question: 'x' });
  pending.end(() => {});
  const signal = await started.promise;
  expect(signal.aborted).toBe(false);
  pending.abort();
  await vi.waitFor(() => expect(signal.aborted).toBe(true));
});

it('reads an unfinished answer without broken characters', () => {
  const json = JSON.stringify({ answer: ' "A—b"\n\u{1F575} é', quotes: [{ passage: 1 }] })
    .replace('—', '\\u2014')
    .replace('\u{1F575}', '\\ud83d\\udd75');
  const full = '"A—b"\n\u{1F575} é';
  for (let end = 0; end <= json.length; end++) {
    const text = readPartialAnswer(json.slice(0, end));
    expect(full.startsWith(text)).toBe(true);
  }
  expect(readPartialAnswer(json)).toBe(full);
});
