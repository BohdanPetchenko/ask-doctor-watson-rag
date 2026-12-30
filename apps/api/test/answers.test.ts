import Anthropic from '@anthropic-ai/sdk';
import { expect, it, vi } from 'vitest';
import { AnswersService } from '../src/answers/answers.service.js';
import { toClaudeError } from '../src/answers/claude-error.js';
import { ClaudeClient } from '../src/answers/claude.client.js';
import { costInDollars } from '../src/answers/pricing.js';
import { FILTERED_ANSWER } from '../src/answers/prompt.js';
import { loadEnv } from '../src/config/env.js';
import type { SearchService } from '../src/search/search.service.js';

const env = loadEnv({ POSTGRES_USER: 'u', POSTGRES_PASSWORD: 'p', POSTGRES_DB: 'd' });
const passages = [
  { chunkId: 1, title: 'A', collection: null, label: null, content: 'It was dark. He ran.' },
  { chunkId: 2, title: 'B', collection: null, label: 'Chapter 1: X', content: 'A dog barked.' },
];

function ask(reply: string, stop_reason = 'end_turn') {
  const search = vi.fn<SearchService['search']>().mockResolvedValue(passages);
  const createMessage = vi.fn<ClaudeClient['createMessage']>().mockResolvedValue({
    content: [
      { type: 'thinking', thinking: '' },
      { type: 'text', text: reply },
    ],
    stop_reason,
    usage: { input_tokens: 1000, output_tokens: 100 },
  } as Anthropic.Message);
  const service = new AnswersService(
    env,
    { search } as unknown as SearchService,
    { createMessage } as unknown as ClaudeClient,
  );
  return { search, createMessage, answer: service.ask('Why?') };
}
const reply = (answer: string, ...quotes: [passage: number, text: string][]) =>
  JSON.stringify({ answer, quotes: quotes.map(([passage, text]) => ({ passage, text })) });

it('answers from the passages, lists each verified quote once and counts the cost', async () => {
  const { search, createMessage, answer } = ask(
    reply('He fled.', [1, 'He ran.'], [2, 'A dog barked. '], [1, 'He ran.']),
  );
  const { usage, ...rest } = await answer;
  expect(rest).toEqual({
    text: 'He fled.',
    citations: [
      { chunkId: 1, title: 'A', label: null, quote: 'He ran.' },
      { chunkId: 2, title: 'B', label: 'Chapter 1: X', quote: 'A dog barked.' },
    ],
    rejectedCitations: 0,
  });
  expect(usage.cost).toBeCloseTo(0.00015);
  expect(search).toHaveBeenCalledWith('Why?', env.ANSWER_PASSAGES);
  const prompt = JSON.stringify(createMessage.mock.lastCall?.[0].messages);
  expect(prompt).toContain('He ran.');
  expect(prompt).toContain('Question: Why?');
  // A chapter title can mislead the model about who is speaking.
  expect(prompt).not.toContain('Chapter 1');
});

it('hides quotes that are not in the passage they name', async () => {
  const { answer } = ask(reply('x', [1, 'He walked.'], [2, 'He ran.'], [9, 'He ran.'], [1, ' ']));
  expect(await answer).toMatchObject({ citations: [], rejectedCitations: 4 });
});

it('replaces a filtered answer and rejects an unfinished or empty one', async () => {
  expect(await ask('{"answer":"Half', 'refusal').answer).toMatchObject({
    text: FILTERED_ANSWER,
    citations: [],
  });
  await expect(ask('{"answer":"Half', 'max_tokens').answer).rejects.toThrow('max_tokens');
  await expect(ask('').answer).rejects.toThrow('did not finish');
  await expect(ask(reply(' ')).answer).rejects.toThrow('empty answer');
});

it('needs a key, and explains errors of the API only', async () => {
  const params = { model: 'm', max_tokens: 1, messages: [] };
  await expect(new ClaudeClient(env).createMessage(params)).rejects.toThrow('ANTHROPIC_API_KEY');
  const explained = (status: number) =>
    String(toClaudeError(Anthropic.APIError.generate(status, { error: {} }, 'no', new Headers())));
  expect(explained(401)).toContain('ANTHROPIC_API_KEY');
  expect(explained(429)).toContain('limit');
  expect(explained(400)).toContain('400');
  const other = new Error('other');
  expect(toClaudeError(other)).toBe(other);
});

it('does not report an unknown price as free', () => {
  expect(costInDollars('some-model', { input_tokens: 1, output_tokens: 1 })).toBeNull();
});
