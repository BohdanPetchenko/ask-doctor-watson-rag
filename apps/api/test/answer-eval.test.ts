import { expect, it, vi } from 'vitest';
import type { AnswersService } from '../src/answers/answers.service.js';
import type { QuestionRewriterService } from '../src/chat/question-rewriter.service.js';
import { loadEnv } from '../src/config/env.js';
import type { CorpusService } from '../src/corpus/corpus.service.js';
import type { EmbeddingsService } from '../src/embeddings/embeddings.service.js';
import { AnswerEvalService } from '../src/evals/answer-eval.service.js';
import { compareAnswerRuns } from '../src/evals/answer-runs.js';
import type { EvalQuestion } from '../src/evals/dataset.js';
import { toJudgeMessage } from '../src/evals/judge-prompt.js';
import type { JudgeService, Verdict } from '../src/evals/judge.service.js';
import type { QuestionsService } from '../src/evals/questions.service.js';
import type { SearchService } from '../src/search/search.service.js';

const env = loadEnv({ POSTGRES_USER: 'u', POSTGRES_PASSWORD: 'p', POSTGRES_DB: 'd' });
const passages = [{ chunkId: 1, title: 'W', collection: null, label: null, content: 'alpha' }];
const fact = (quote: string) => ({ anyOf: [{ work: 'W', quote }] });
const history = [{ role: 'user' as const, content: 'B is here' }];
const questions: EvalQuestion[] = [
  { id: 'a', category: 'multi', question: 'A?', answer: 'R', evidence: [fact('alpha'), fact('z')] },
  {
    id: 'b',
    category: 'follow-up',
    question: 'he?',
    standalone: 'B?',
    answer: 'R',
    evidence: [],
    history,
  },
  { id: 'c', category: 'off-topic', question: 'C?', answer: 'R', evidence: [] },
];
const verdicts: Record<string, Partial<Verdict>> = {
  a: { correctness: 'partial', missing: ['z'] },
  b: { unsupported: ['invented'] },
};

function createService({ failOn }: { failOn?: string } = {}) {
  const ask = vi.fn((question: string) =>
    question === failOn
      ? Promise.reject(new Error('down'))
      : Promise.resolve({
          text: `Answer to ${question}`,
          citations: [{ chunkId: 1, title: 'W', label: null, quote: 'alpha' }],
          rejectedCitations: question === 'A?' ? 1 : 0,
          passages,
          usage: { inputTokens: 10, outputTokens: 1, cost: 0.5 },
        }),
  );
  const judge = vi.fn(({ id }: EvalQuestion) =>
    Promise.resolve({
      verdict: {
        missing: [],
        unsupported: [],
        reason: 'r',
        correctness: 'correct' as const,
        ...verdicts[id],
      },
      usage: { inputTokens: 20, outputTokens: 2, cost: 1 },
    }),
  );
  const runs = {
    findLatest: vi.fn().mockResolvedValue(null),
    save: vi.fn().mockResolvedValue('f.json'),
  };
  const service = new AnswerEvalService(
    env,
    {
      loadVerified: () => Promise.resolve({ questions, hash: 'h' }),
      getByIds: (ids: string[]) => Promise.resolve(questions.filter((q) => ids.includes(q.id))),
    } as unknown as QuestionsService,
    { getChunking: () => Promise.resolve({}) } as unknown as CorpusService,
    { assertFullyEmbedded: () => Promise.resolve(), tokensUsed: 3 } as unknown as EmbeddingsService,
    { rerankTokensUsed: 4 } as unknown as SearchService,
    {
      rewrite: (messages: unknown[], question: string) =>
        Promise.resolve(
          messages.length
            ? { question: 'Who is B?', usage: { inputTokens: 5, outputTokens: 1, cost: 0.25 } }
            : { question, usage: null },
        ),
    } as unknown as QuestionRewriterService,
    { ask } as unknown as AnswersService,
    { judge } as unknown as JudgeService,
    runs,
  );
  return { service, ask, runs };
}

it('grades every question in order and saves a complete run', async () => {
  const { service, ask, runs } = createService();
  const { run, fileName } = await service.run();
  expect(run.outcomes.map(({ id }) => id)).toEqual(['a', 'b', 'c']);
  expect(run.outcomes[0]).toMatchObject({ factsInPassages: 1, factsTotal: 2, rejectedQuotes: 1 });
  expect(run.metrics).toEqual({
    questions: 3,
    correct: 2 / 3,
    partial: 1 / 3,
    grounded: 2 / 3,
    verbatimQuotes: 3 / 4,
  });
  expect(run.cost).toEqual({ answers: 1.75, judge: 3 });
  expect(run.tokens.judge).toEqual({ input: 60, output: 6 });
  // A follow-up goes through the rewriter, as in the chat.
  expect(ask).toHaveBeenCalledWith('Who is B?');
  expect(run.outcomes[1]?.rewritten).toBe('Who is B?');
  expect(run.outcomes[0]).not.toHaveProperty('rewritten');
  expect(fileName).toBe('f.json');
  expect(runs.save).toHaveBeenCalledWith('answers', run);
});

it('does not save a part of the questions or a run with failed requests', async () => {
  const partial = createService();
  expect((await partial.service.run(['c'])).run.outcomes).toHaveLength(1);
  expect(partial.runs.save).not.toHaveBeenCalled();

  const failing = createService({ failOn: 'Who is B?' });
  const { run, failures } = await failing.service.run();
  expect(run.outcomes.map(({ id }) => id)).toEqual(['a', 'c']);
  expect(failures).toMatchObject([{ id: 'b' }]);
  expect(failing.runs.save).not.toHaveBeenCalled();
});

it('estimates the cost for the number of questions', async () => {
  const { service } = createService();
  const all = await service.estimateCost();
  const one = await service.estimateCost(['a']);
  expect(all.questions).toBe(3);
  expect(all.cost).toBeCloseTo((one.cost ?? 0) * 3);
});

it('warns when the judge or the questions differ, and names changed answers', async () => {
  const { run } = await createService().service.run();
  const better = {
    ...run,
    outcomes: run.outcomes.map((o) => ({ ...o, correctness: 'correct' as const })),
  };
  expect(compareAnswerRuns(run, better).join('\n')).toContain('now correct: a');
  expect(compareAnswerRuns(run, better).join('\n')).not.toContain('NOT comparable');
  const other = { ...run, datasetHash: 'x', judge: { ...run.judge, promptHash: 'x' } };
  expect(compareAnswerRuns(run, other).join('\n')).toContain('the questions and the judge changed');
});

it('tells the judge what to expect and hides nothing it needs', () => {
  const [multi, followUp, offTopic] = questions as [EvalQuestion, EvalQuestion, EvalQuestion];
  expect(toJudgeMessage(multi, passages, 'X')).toMatch(
    /alpha[^]*A\?[^]*expected answer is: R[^]*X/,
  );
  expect(toJudgeMessage(followUp, passages, 'X')).toContain('B?');
  expect(toJudgeMessage(offTopic, passages, 'X')).toContain('declines politely');
});
