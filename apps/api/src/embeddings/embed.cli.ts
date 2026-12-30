import { parseArgs } from 'node:util';
import { loadEnv } from '../config/env.js';
import { createKnex } from '../database/knex.js';
import { createEmbeddingProvider } from './embedding-provider.js';
import { embedMissingChunks } from './embedding-store.js';

const { values } = parseArgs({ options: { force: { type: 'boolean', default: false } } });
const env = loadEnv();
const provider = createEmbeddingProvider(env);
const knex = createKnex(env);

try {
  if (values.force) await knex(provider.model.table).truncate();
  const startedAt = Date.now();
  let lastReport = startedAt;
  const count = await embedMissingChunks(knex, provider, (done, total) => {
    if (Date.now() - lastReport < 15_000 && done < total) return;
    lastReport = Date.now();
    console.log(`${done} of ${total} chunks`);
  });
  const seconds = Math.round((Date.now() - startedAt) / 1000);
  console.log(`${env.EMBEDDING_MODEL}: embedded ${count} chunks in ${seconds} s.`);
} finally {
  await knex.destroy();
}
