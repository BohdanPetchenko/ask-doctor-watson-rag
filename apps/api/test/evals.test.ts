import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { loadDataset } from '../src/evals/dataset.js';
import { scoreRetrieval, summarize } from '../src/evals/retrieval-metrics.js';
import { compareRuns, type RetrievalRun } from '../src/evals/retrieval-runs.js';

const fact = (...quotes: string[]) => ({ anyOf: quotes.map((quote) => ({ work: 'W', quote })) });
const passages = (...contents: string[]) => contents.map((content) => ({ title: 'W', content }));

describe('questions.json', () => {
  it('is valid and covers every category', async () => {
    const path = fileURLToPath(new URL('../../../evals/questions.json', import.meta.url));
    const { questions } = await loadDataset(path);
    expect(questions.length).toBeGreaterThanOrEqual(40);
    expect(new Set(questions.map((question) => question.category)).size).toBe(5);
  });
});

describe('retrieval metrics', () => {
  const question = {
    id: 'q',
    category: 'multi',
    evidence: [fact('missing', 'alpha'), fact('omega')],
  };

  it('uses the best rank and counts facts in the top 5', () => {
    const results = passages('-', 'the alpha one', '-', '-', '-', 'omega');
    expect(scoreRetrieval(question, results)).toMatchObject({
      rank: 2,
      factsFound: 1,
      factsTotal: 2,
    });
  });

  it('ignores the quote in a different work', () => {
    const evidence = [{ anyOf: [{ work: 'Another work', quote: 'alpha' }] }];
    expect(scoreRetrieval({ ...question, evidence }, passages('alpha')).rank).toBeNull();
  });

  it('averages hits and reciprocal ranks, counting misses as zero', () => {
    const outcome = (rank: number | null) => ({
      id: `${rank}`,
      category: 'fact',
      rank,
      factsFound: rank && rank <= 5 ? 1 : 0,
      factsTotal: 1,
    });
    const metrics = summarize([outcome(1), outcome(2), outcome(10), outcome(null)]);
    expect(metrics).toEqual({ questions: 4, hitAt5: 0.5, mrr: 0.4, factRecallAt5: 0.5 });
  });
});

describe('compareRuns', () => {
  const run = (rank: number | null, datasetHash = 'a'): RetrievalRun => {
    const outcomes = [{ id: 'q1', category: 'fact', rank, factsFound: 0, factsTotal: 1 }];
    return {
      startedAt: '2026-01-01T00:00:00.000Z',
      gitCommit: 'abc',
      datasetHash,
      embeddingModel: 'm',
      chunking: {},
      search: {},
      metrics: summarize(outcomes),
      metricsByCategory: {},
      outcomes,
    };
  };

  it('names questions that changed between hit and miss', () => {
    expect(compareRuns(run(null), run(1)).join('\n')).toContain('now found: q1');
    expect(compareRuns(run(5), run(6)).join('\n')).toContain('now missed: q1');
  });

  it('warns when the questions differ', () => {
    expect(compareRuns(run(1), run(1, 'b')).join('\n')).toContain('NOT comparable');
    expect(compareRuns(run(1), run(1)).join('\n')).not.toContain('NOT comparable');
  });
});
