import type { Knex } from 'knex';
import { toSql } from 'pgvector/knex';
import type { EmbeddingProvider } from './embedding-provider.js';
import type { EmbeddingModel } from './models.js';
import { toPassage } from './passage.js';

/** Small batches keep memory low when the model runs here; an API prefers fewer, larger requests. */
const BATCH_SIZES = { local: 16, voyage: 128 };

export interface ChunkToEmbed {
  id: number;
  sectionId: number;
  title: string;
  label: string | null;
  content: string;
}

/** Chunks that have no vector yet, in reading order. */
export async function findChunksToEmbed(
  knex: Knex,
  { table }: EmbeddingModel,
  work?: string,
): Promise<ChunkToEmbed[]> {
  const query = knex('chunks as c')
    .join('sections as s', 's.id', 'c.section_id')
    .join('works as w', 'w.id', 's.work_id')
    .leftJoin(`${table} as e`, 'e.chunk_id', 'c.id')
    .whereNull('e.chunk_id')
    .orderBy(['c.section_id', 'c.char_start'])
    .select<ChunkToEmbed[]>('c.id', 'c.section_id as sectionId', 'w.title', 's.label', 'c.content');
  if (work) void query.where('w.title', work);
  return query;
}

/** Rough count for a cost estimate: English prose has a little over 4 characters per token. */
export function estimateTokens(chunks: ChunkToEmbed[]): number {
  return Math.ceil(chunks.reduce((sum, chunk) => sum + toPassage(chunk).length, 0) / 4);
}

/**
 * A contextual model gets a whole section per batch. Batches are stored in one insert, so after an
 * interrupted run a section is either complete or absent and never loses its context.
 */
export function toBatches(chunks: ChunkToEmbed[], model: EmbeddingModel): ChunkToEmbed[][] {
  if (model.provider === 'voyage' && model.contextual) {
    return [...Map.groupBy(chunks, (chunk) => chunk.sectionId).values()];
  }
  const size = BATCH_SIZES[model.provider];
  return Array.from({ length: Math.ceil(chunks.length / size) }, (_, i) =>
    chunks.slice(i * size, (i + 1) * size),
  );
}

/** Every batch is saved, so an interrupted run can be resumed. */
export async function embedChunks(
  knex: Knex,
  provider: EmbeddingProvider,
  chunks: ChunkToEmbed[],
  onProgress: (done: number) => void,
): Promise<void> {
  let done = 0;
  for (const batch of toBatches(chunks, provider.model)) {
    const vectors = await provider.embedPassages(batch.map(toPassage));
    await knex(provider.model.table).insert(
      batch.map((chunk, i) => {
        const vector = vectors[i];
        if (!vector) throw new Error(`No vector for chunk ${chunk.id}`);
        return { chunk_id: chunk.id, embedding: toSql(vector) };
      }),
    );
    done += batch.length;
    onProgress(done);
  }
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
