import { loadEnv } from '../config/env.js';
import { createKnex } from '../database/knex.js';
import { createEmbeddingProvider } from '../embeddings/embedding-provider.js';
import { assertFullyEmbedded } from '../embeddings/embedding-store.js';
import { createReranker } from './reranker.js';
import { SearchService } from './search-service.js';

const question = process.argv.slice(2).join(' ').trim();
if (!question) throw new Error('Usage: npm run search -- "your question"');

const env = loadEnv();
const provider = createEmbeddingProvider(env);
const knex = createKnex(env);
try {
  await assertFullyEmbedded(knex, provider.model);
  const reranker = env.SEARCH_METHOD === 'rerank' ? createReranker(env) : undefined;
  const service = new SearchService(knex, provider, env.SEARCH_METHOD, reranker);
  const results = await service.search(question, 5);
  results.forEach((result, i) => {
    const source = [result.title, result.label].filter(Boolean).join(' | ');
    console.log(`\n${i + 1}. ${source} (chunk ${result.chunkId})`);
    console.log(result.content);
  });
} finally {
  await knex.destroy();
}
