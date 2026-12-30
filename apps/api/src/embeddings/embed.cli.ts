import { parseArgs } from 'node:util';
import { loadEnv } from '../config/env.js';
import { createKnex } from '../database/knex.js';
import { createEmbeddingProvider } from './embedding-provider.js';
import { embedChunks, estimateTokens, findChunksToEmbed } from './embedding-store.js';

// Usage: npm run embed [-- --force] [-- --work "The Speckled Band"]
const { values } = parseArgs({
  options: { force: { type: 'boolean', default: false }, work: { type: 'string' } },
});
const env = loadEnv();
const provider = createEmbeddingProvider(env);
const { model } = provider;
const knex = createKnex(env);

const dollars = (tokens: number) =>
  model.provider === 'voyage'
    ? `$${((tokens / 1_000_000) * model.pricePerMillionTokens).toFixed(4)} at list price`
    : 'free';

try {
  if (values.force) await knex(model.table).truncate();
  const chunks = await findChunksToEmbed(knex, model, values.work);
  const estimate = estimateTokens(chunks);
  console.log(
    `${env.EMBEDDING_MODEL}: ${chunks.length} chunks to embed, about ${estimate} tokens (${dollars(estimate)}).`,
  );

  const startedAt = Date.now();
  let lastReport = startedAt;
  await embedChunks(knex, provider, chunks, (done) => {
    if (Date.now() - lastReport < 15_000 && done < chunks.length) return;
    lastReport = Date.now();
    console.log(`${done} of ${chunks.length} chunks`);
  });
  const seconds = Math.round((Date.now() - startedAt) / 1000);
  console.log(`Embedded ${chunks.length} chunks in ${seconds} s.`);
} finally {
  // Reported after a failure too: finished requests are billed anyway.
  if (provider.tokensUsed) {
    console.log(`Billed ${provider.tokensUsed} tokens (${dollars(provider.tokensUsed)}).`);
  }
  await knex.destroy();
}
