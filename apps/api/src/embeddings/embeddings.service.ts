import { Inject, Injectable } from '@nestjs/common';
import { UserFacingError } from '../user-facing-error.js';
import { toBatches } from './batches.js';
import { EMBEDDING_PROVIDER, type EmbeddingProvider } from './embedding-provider.js';
import { type ChunkToEmbed, EmbeddingsRepository } from './embeddings.repository.js';
import type { EmbeddingModel } from './models.js';
import { toPassage } from './passage.js';

@Injectable()
export class EmbeddingsService {
  constructor(
    @Inject(EMBEDDING_PROVIDER) private readonly provider: EmbeddingProvider,
    private readonly repository: EmbeddingsRepository,
  ) {}

  get model(): EmbeddingModel {
    return this.provider.model;
  }

  /** Tokens billed by a paid API so far, 0 for local models. */
  get tokensUsed(): number {
    return this.provider.tokensUsed;
  }

  embedQuery(question: string): Promise<number[]> {
    return this.provider.embedQuery(question);
  }

  findChunksToEmbed(work?: string): Promise<ChunkToEmbed[]> {
    return this.repository.findChunksWithoutVector(this.model.table, work);
  }

  /** Every batch is saved, so an interrupted run can be resumed. */
  async embedChunks(chunks: ChunkToEmbed[], onProgress: (done: number) => void): Promise<void> {
    let done = 0;
    for (const batch of toBatches(chunks, this.model)) {
      const vectors = await this.provider.embedPassages(batch.map(toPassage));
      await this.repository.insert(
        this.model.table,
        batch.map((chunk, i) => {
          const vector = vectors[i];
          if (!vector) throw new Error(`No vector for chunk ${chunk.id}`);
          return { chunkId: chunk.id, vector };
        }),
      );
      done += batch.length;
      onProgress(done);
    }
  }

  deleteVectors(): Promise<void> {
    return this.repository.clear(this.model.table);
  }

  /** Search over a partly embedded corpus would silently miss passages. */
  async assertFullyEmbedded(): Promise<void> {
    const { chunks, vectors } = await this.repository.count(this.model.table);
    if (chunks === 0) throw new UserFacingError('The corpus is empty. Run: npm run ingest');
    if (chunks !== vectors) {
      throw new UserFacingError(`${vectors} of ${chunks} chunks have vectors. Run: npm run embed`);
    }
  }
}
