import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { loadEnv } from '../config/env.js';
import { createKnex } from '../database/knex.js';
import { createEmbeddingProvider } from '../embeddings/embedding-provider.js';
import { assertFullyEmbedded } from '../embeddings/embedding-store.js';
import { createReranker } from '../search/reranker.js';
import { SEARCH_METHODS } from '../search/search-method.js';
import { RERANK_CANDIDATES, SearchService } from '../search/search-service.js';
import { assertEvidenceExists, loadDataset } from './dataset.js';
import {
  isHit,
  type RetrievalMetrics,
  type RetrievalOutcome,
  scoreRetrieval,
  SEARCH_DEPTH,
  summarize,
} from './retrieval-metrics.js';
import { compareRuns, readLatestRun, type RetrievalRun, saveRun } from './retrieval-runs.js';

const EVALS_DIRECTORY = fileURLToPath(new URL('../../../../evals', import.meta.url));
const RUNS_DIRECTORY = `${EVALS_DIRECTORY}/runs`;

// Usage: npm run eval:retrieval [-- --method hybrid|keyword|vector|rerank]
const { values: args } = parseArgs({ options: { method: { type: 'string' } } });
const env = loadEnv();
const method = SEARCH_METHODS.find((name) => name === (args.method ?? env.SEARCH_METHOD));
if (!method) throw new Error(`--method must be one of: ${SEARCH_METHODS.join(', ')}`);
const provider = createEmbeddingProvider(env);
const reranker = method === 'rerank' ? createReranker(env) : undefined;
const knex = createKnex(env);
try {
  const startedAt = new Date().toISOString();
  const { questions, hash } = await loadDataset(`${EVALS_DIRECTORY}/questions.json`);
  await assertFullyEmbedded(knex, provider.model);
  await assertEvidenceExists(knex, questions);
  const corpus = await knex('corpus_info').first<{ chunking: unknown }>('chunking');

  const service = new SearchService(knex, provider, method, reranker);
  const outcomes: RetrievalOutcome[] = [];
  for (const question of questions) {
    // Questions without an answer in the stories have nothing to find.
    if (question.evidence.length === 0) continue;
    const query = question.standalone ?? question.question;
    outcomes.push(scoreRetrieval(question, await service.search(query, SEARCH_DEPTH)));
  }

  const categories = [...new Set(outcomes.map((outcome) => outcome.category))];
  const run: RetrievalRun = {
    startedAt,
    gitCommit: process.env.GIT_COMMIT || 'unknown',
    datasetHash: hash,
    embeddingModel: env.EMBEDDING_MODEL,
    chunking: corpus.chunking,
    search: {
      method,
      depth: SEARCH_DEPTH,
      ...(reranker && { reranker: reranker.model, rerankCandidates: RERANK_CANDIDATES }),
    },
    metrics: summarize(outcomes),
    metricsByCategory: Object.fromEntries(
      categories.map((name) => [name, summarize(outcomes.filter((o) => o.category === name))]),
    ),
    outcomes,
  };

  console.log(`Search method: ${method}`);
  const rounded = (metrics: RetrievalMetrics) => ({
    questions: metrics.questions,
    hitAt5: metrics.hitAt5.toFixed(3),
    mrr: metrics.mrr.toFixed(3),
    factRecallAt5: metrics.factRecallAt5.toFixed(3),
  });
  console.table({
    ...Object.fromEntries(
      Object.entries(run.metricsByCategory).map(([name, metrics]) => [name, rounded(metrics)]),
    ),
    all: rounded(run.metrics),
  });
  const misses = outcomes.filter((outcome) => !isHit(outcome));
  console.log(`Missed in the top 5: ${misses.length || 'none'}`);
  for (const { id, rank } of misses) console.log(`  ${id}${rank ? ` (rank ${rank})` : ''}`);

  const previous = await readLatestRun(RUNS_DIRECTORY);
  console.log(`\n${previous ? compareRuns(previous, run).join('\n') : 'No previous run.'}`);
  console.log(`\nSaved evals/runs/${await saveRun(RUNS_DIRECTORY, run)}`);
} finally {
  // Reported after a failure too: finished requests are billed anyway.
  if (provider.tokensUsed) console.log(`Embedding tokens billed: ${provider.tokensUsed}`);
  if (reranker) console.log(`Reranker tokens billed: ${reranker.tokensUsed}`);
  await knex.destroy();
}
