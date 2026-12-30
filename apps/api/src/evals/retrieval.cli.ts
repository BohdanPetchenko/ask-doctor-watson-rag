import { parseArgs } from 'node:util';
import { runCli } from '../cli.js';
import { EmbeddingsService } from '../embeddings/embeddings.service.js';
import { SEARCH_METHODS } from '../search/search-method.js';
import { SearchService } from '../search/search.service.js';
import { RetrievalEvalService } from './retrieval-eval.service.js';
import { isHit, type RetrievalMetrics } from './retrieval-metrics.js';
import { compareRuns } from './retrieval-runs.js';

// Usage: npm run eval:retrieval [-- --method hybrid|keyword|vector|rerank]
const { values: args } = parseArgs({ options: { method: { type: 'string' } } });
const method = SEARCH_METHODS.find((name) => name === args.method);
if (args.method && !method) {
  throw new Error(`--method must be one of: ${SEARCH_METHODS.join(', ')}`);
}

const rounded = (metrics: RetrievalMetrics) => ({
  questions: metrics.questions,
  hitAt5: metrics.hitAt5.toFixed(3),
  mrr: metrics.mrr.toFixed(3),
  factRecallAt5: metrics.factRecallAt5.toFixed(3),
});

await runCli(async (app) => {
  try {
    const { run, previous, fileName } = await app.get(RetrievalEvalService).run(method);
    console.log(`Search: ${JSON.stringify(run.search)}`);
    console.table({
      ...Object.fromEntries(
        Object.entries(run.metricsByCategory).map(([name, metrics]) => [name, rounded(metrics)]),
      ),
      all: rounded(run.metrics),
    });
    const misses = run.outcomes.filter((outcome) => !isHit(outcome));
    console.log(`Missed in the top 5: ${misses.length || 'none'}`);
    for (const { id, rank } of misses) console.log(`  ${id}${rank ? ` (rank ${rank})` : ''}`);

    console.log(`\n${previous ? compareRuns(previous, run).join('\n') : 'No previous run.'}`);
    console.log(`\nSaved evals/runs/${fileName}`);
  } finally {
    // Reported after a failure too: finished requests are billed anyway.
    const { tokensUsed } = app.get(EmbeddingsService);
    const { rerankTokensUsed } = app.get(SearchService);
    if (tokensUsed) console.log(`Embedding tokens billed: ${tokensUsed}`);
    if (rerankTokensUsed) console.log(`Reranker tokens billed: ${rerankTokensUsed}`);
  }
});
