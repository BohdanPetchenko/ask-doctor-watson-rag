import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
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

const PREFIX = 'retrieval-';

export async function readLatestRun(directory: string): Promise<RetrievalRun | null> {
  await mkdir(directory, { recursive: true });
  // Names contain an ISO date, so they sort by time.
  const names = (await readdir(directory)).filter((name) => name.startsWith(PREFIX)).sort();
  const latest = names.at(-1);
  if (!latest) return null;
  return JSON.parse(await readFile(join(directory, latest), 'utf8')) as RetrievalRun;
}

export async function saveRun(directory: string, run: RetrievalRun): Promise<string> {
  const name = `${PREFIX}${run.startedAt.replaceAll(':', '-')}.json`;
  await writeFile(join(directory, name), `${JSON.stringify(run, null, 2)}\n`);
  return name;
}

/** Lines that describe what changed since the previous run. */
export function compareRuns(previous: RetrievalRun, current: RetrievalRun): string[] {
  const lines = [`Compared with ${previous.startedAt} (${previous.gitCommit}):`];
  if (previous.datasetHash !== current.datasetHash) {
    lines.push('  WARNING: the questions have changed, so the results are NOT comparable.');
  }
  for (const key of ['embeddingModel', 'chunking', 'search'] as const) {
    const [before, after] = [JSON.stringify(previous[key]), JSON.stringify(current[key])];
    if (before !== after) lines.push(`  ${key}: ${before} -> ${after}`);
  }
  for (const key of ['hitAt5', 'mrr', 'factRecallAt5'] as const) {
    const delta = current.metrics[key] - previous.metrics[key];
    const sign = delta >= 0 ? '+' : '';
    lines.push(
      `  ${key}: ${previous.metrics[key].toFixed(3)} -> ${current.metrics[key].toFixed(3)} (${sign}${delta.toFixed(3)})`,
    );
  }
  const before = new Map(previous.outcomes.map((outcome) => [outcome.id, isHit(outcome)]));
  const changed = (hit: boolean) =>
    current.outcomes.filter((o) => isHit(o) === hit && before.get(o.id) === !hit).map((o) => o.id);
  const [fixed, broken] = [changed(true), changed(false)];
  if (fixed.length) lines.push(`  now found: ${fixed.join(', ')}`);
  if (broken.length) lines.push(`  now missed: ${broken.join(', ')}`);
  return lines;
}
