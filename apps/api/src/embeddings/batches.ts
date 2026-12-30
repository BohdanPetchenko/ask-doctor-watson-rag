import type { ChunkToEmbed } from './embeddings.repository.js';
import type { EmbeddingModel } from './models.js';
import { toPassage } from './passage.js';

/** Small batches keep memory low when the model runs here; an API prefers fewer, larger requests. */
const BATCH_SIZES = { local: 16, voyage: 128 };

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
