import type { Env } from '../config/env.js';
import { LocalEmbeddingProvider } from './local-embedding-provider.js';
import { EMBEDDING_MODELS, type EmbeddingModel } from './models.js';

export interface EmbeddingProvider {
  readonly model: EmbeddingModel;
  /** Questions and passages are separate because retrieval models encode them differently. */
  embedQuery(text: string): Promise<number[]>;
  embedPassages(texts: string[]): Promise<number[][]>;
}

export function createEmbeddingProvider(env: Env): EmbeddingProvider {
  const model = EMBEDDING_MODELS[env.EMBEDDING_MODEL];
  switch (model.provider) {
    case 'local':
      return new LocalEmbeddingProvider(model);
  }
}
