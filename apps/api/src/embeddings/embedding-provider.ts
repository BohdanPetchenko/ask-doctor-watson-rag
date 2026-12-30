import type { Env } from '../config/env.js';
import { LocalEmbeddingProvider } from './local-embedding-provider.js';
import { EMBEDDING_MODELS, type EmbeddingModel } from './models.js';
import type { VoyageClient } from '../voyage/voyage.client.js';
import { VoyageEmbeddingProvider } from './voyage-embedding-provider.js';

export const EMBEDDING_PROVIDER = Symbol('EMBEDDING_PROVIDER');

export interface EmbeddingProvider {
  readonly model: EmbeddingModel;
  /** Tokens billed by a paid API so far, 0 for local models. */
  readonly tokensUsed: number;
  /** Questions and passages are separate because retrieval models encode them differently. */
  embedQuery(text: string): Promise<number[]>;
  /** A contextual model expects all passages of one section, in reading order. */
  embedPassages(texts: string[]): Promise<number[][]>;
}

export function createEmbeddingProvider(env: Env, voyage: VoyageClient): EmbeddingProvider {
  const model: EmbeddingModel = EMBEDDING_MODELS[env.EMBEDDING_MODEL];
  switch (model.provider) {
    case 'local':
      return new LocalEmbeddingProvider(model);
    case 'voyage':
      return new VoyageEmbeddingProvider(model, voyage);
  }
}
