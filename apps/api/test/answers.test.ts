import { expect, it, vi } from 'vitest';
import { AnswersService } from '../src/answers/answers.service.js';
import { FILTERED_ANSWER } from '../src/answers/prompt.js';
import type { ClaudeClient } from '../src/claude/claude.client.js';
import { loadEnv } from '../src/config/env.js';
import type { SearchService } from '../src/search/search.service.js';

const env = loadEnv({ POSTGRES_USER: 'u', POSTGRES_PASSWORD: 'p', POSTGRES_DB: 'd' });
const usage = { inputTokens: 1000, outputTokens: 100, cost: 0.1 };
const passages = [
  { chunkId: 1, title: 'A', collection: null, label: null, content: 'It was dark. He ran.' },
  { chunkId: 2, title: 'B', collection: null, label: 'Chapter 1: X', content: 'A dog barked.' },
];

function ask(answer: string | null, ...quotes: [passage: number, text: string][]) {
  const reply = answer === null ? null : { answer, quotes: quotes.map(toQuote) };
  const search = vi.fn<SearchService['searchWithContext']>().mockResolvedValue(passages);
  const claude = { ask: vi.fn().mockResolvedValue({ reply, usage }) };
  const service = new AnswersService(
    env,
    { searchWithContext: search } as unknown as SearchService,
    claude as unknown as ClaudeClient,
  );
  return { service, search, claude, answer: service.ask('Why?') };
}
const toQuote = ([passage, text]: [number, string]) => ({ passage, text });

it('answers from the passages and lists each verified quote once', async () => {
  const { search, claude, answer } = ask(
    ' He fled. ',
    [1, 'He ran.'],
    [2, 'A dog barked. '],
    [1, 'He ran.'],
  );
  expect(await answer).toEqual({
    text: 'He fled.',
    citations: [
      { chunkId: 1, title: 'A', label: null, quote: 'He ran.' },
      { chunkId: 2, title: 'B', label: 'Chapter 1: X', quote: 'A dog barked.' },
    ],
    rejectedCitations: 0,
    passages,
    usage,
  });
  expect(search).toHaveBeenCalledWith('Why?', env.ANSWER_PASSAGES, env.ANSWER_NEIGHBOURS);
  const { prompt } = claude.ask.mock.lastCall?.[0] as { prompt: string };
  expect(prompt).toContain('He ran.');
  expect(prompt).toContain('Question: Why?');
  // A chapter title can mislead the model about who is speaking.
  expect(prompt).not.toContain('Chapter 1');
});

it('hides quotes that are not in the passage they name', async () => {
  const { answer } = ask('x', [1, 'He walked.'], [2, 'He ran.'], [9, 'He ran.'], [1, ' ']);
  expect(await answer).toMatchObject({ citations: [], rejectedCitations: 4 });
});

it('replaces a filtered answer and rejects an empty one', async () => {
  expect(await ask(null).answer).toMatchObject({ text: FILTERED_ANSWER, citations: [] });
  await expect(ask(' ').answer).rejects.toThrow('empty answer');
});

it('shows only the answer while the reply is being written', async () => {
  const { service, claude } = ask('He fled.');
  const onText = vi.fn();
  await service.ask('Why?', { onText });
  const options = claude.ask.mock.lastCall?.[1] as { onText: (json: string) => void };
  options.onText('{"answer":"He fl');
  options.onText('{"answer":"He fled.","quotes":[{"passage":1,"text":"He');
  expect(onText.mock.calls).toEqual([['He fl'], ['He fled.']]);
});
