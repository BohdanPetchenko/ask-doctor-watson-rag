import type { Knex } from 'knex';
import { toSql } from 'pgvector/knex';
import type { EmbeddingProvider } from './embedding-provider.js';
import type { EmbeddingModel } from './models.js';
import { toPassage } from './passage.js';

const BATCH_SIZE = 16;

interface PendingChunk {
  id: number;
  title: string;
  label: string | null;
  content: string;
}

/** Embeds chunks that have no vector yet. Every batch is saved, so a run can be resumed. */
export async function embedMissingChunks(
  knex: Knex,
  provider: EmbeddingProvider,
  onProgress: (done: number, total: number) => void,
): Promise<number> {
  const { table } = provider.model;
  const chunks = await knex('chunks as c')
    .join('sections as s', 's.id', 'c.section_id')
    .join('works as w', 'w.id', 's.work_id')
    .leftJoin(`${table} as e`, 'e.chunk_id', 'c.id')
    .whereNull('e.chunk_id')
    .orderBy('c.id')
    .select<PendingChunk[]>('c.id', 'w.title', 's.label', 'c.content');

  for (let i = 0; i < chunks.length; i += BATCH_SIZE) {
    const batch = chunks.slice(i, i + BATCH_SIZE);
    const vectors = await provider.embedPassages(batch.map(toPassage));
    await knex(table).insert(
      batch.map((chunk, j) => {
        const vector = vectors[j];
        if (!vector) throw new Error(`No vector for chunk ${chunk.id}`);
        return { chunk_id: chunk.id, embedding: toSql(vector) };
      }),
    );
    onProgress(i + batch.length, chunks.length);
  }
  return chunks.length;
}

/** Search over a partly embedded corpus would silently miss passages. */
export async function assertFullyEmbedded(knex: Knex, model: EmbeddingModel): Promise<void> {
  const { rows } = await knex.raw<{ rows: { chunks: number; vectors: number }[] }>(
    'SELECT (SELECT count(*)::int FROM chunks) AS chunks, (SELECT count(*)::int FROM ??) AS vectors',
    [model.table],
  );
  const { chunks = 0, vectors = 0 } = rows[0] ?? {};
  if (chunks === 0) throw new Error('The corpus is empty. Run: npm run ingest');
  if (chunks !== vectors) {
    throw new Error(`${vectors} of ${chunks} chunks have vectors. Run: npm run embed`);
  }
}
