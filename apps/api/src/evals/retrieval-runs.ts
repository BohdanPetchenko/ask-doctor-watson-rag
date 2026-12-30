import { describeFlips, describeMetrics, describeSettings } from './compare.js';
import { isHit, type RetrievalMetrics, type RetrievalOutcome } from './retrieval-metrics.js';

export interface RetrievalRun {
  startedAt: string;
  gitCommit: string;
  datasetHash: string;
  embeddingModel: string;
  chunking: unknown;
  search: unknown;
  metrics: RetrievalMetrics;
  metricsByCategory: Record<string, RetrievalMetrics>;
  outcomes: RetrievalOutcome[];
}

/** Lines that describe what changed since the previous run. */
export function compareRuns(previous: RetrievalRun, current: RetrievalRun): string[] {
  const lines = [`Compared with ${previous.startedAt} (${previous.gitCommit}):`];
  if (previous.datasetHash !== current.datasetHash) {
    lines.push('  WARNING: the questions have changed, so the results are NOT comparable.');
  }
  return [
    ...lines,
    ...describeSettings(previous, current, ['embeddingModel', 'chunking', 'search']),
    ...describeMetrics(previous.metrics, current.metrics, ['hitAt5', 'mrr', 'factRecallAt5']),
    ...describeFlips(previous.outcomes, current.outcomes, isHit, ['now found', 'now missed']),
  ];
}
