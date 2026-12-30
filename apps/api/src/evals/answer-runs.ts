import { type AnswerMetrics, type AnswerOutcome, isCorrect } from './answer-metrics.js';
import { describeFlips, describeMetrics, describeSettings } from './compare.js';

interface PromptedModel {
  model: string;
  effort: string;
  promptHash: string;
}

export interface AnswerRun {
  startedAt: string;
  gitCommit: string;
  datasetHash: string;
  embeddingModel: string;
  chunking: unknown;
  search: unknown;
  answers: PromptedModel;
  /** Missing in runs of 2026-12-30, which used the rewritten questions of the reference set. */
  rewrite?: PromptedModel;
  judge: PromptedModel;
  metrics: AnswerMetrics;
  metricsByCategory: Record<string, AnswerMetrics>;
  tokens: { answers: TokenCount; judge: TokenCount; embedding: number; rerank: number };
  /** Dollars spent on Claude, null when a price is not known. */
  cost: { answers: number | null; judge: number | null };
  outcomes: AnswerOutcome[];
}

export interface TokenCount {
  input: number;
  output: number;
}

/** Lines that describe what changed since the previous run. */
export function compareAnswerRuns(previous: AnswerRun, current: AnswerRun): string[] {
  const changed = [
    previous.datasetHash !== current.datasetHash && 'the questions',
    JSON.stringify(previous.judge) !== JSON.stringify(current.judge) && 'the judge',
  ].filter(Boolean);
  return [
    `Compared with ${previous.startedAt} (${previous.gitCommit}):`,
    ...(changed.length
      ? [`  WARNING: ${changed.join(' and ')} changed, so the results are NOT comparable.`]
      : []),
    ...describeSettings(previous, current, [
      'embeddingModel',
      'chunking',
      'search',
      'answers',
      'rewrite',
      'judge',
    ]),
    ...describeMetrics(previous.metrics, current.metrics, [
      'correct',
      'partial',
      'grounded',
      'verbatimQuotes',
    ]),
    ...describeFlips(previous.outcomes, current.outcomes, isCorrect, [
      'now correct',
      'no longer correct',
    ]),
  ];
}
