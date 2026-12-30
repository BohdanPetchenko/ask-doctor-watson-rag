interface BaseModel {
  dimensions: number;
  /** Every model has its own table: vectors of different models are never comparable. */
  table: string;
}

export interface LocalEmbeddingModel extends BaseModel {
  provider: 'local';
  /** Hugging Face repository and the exact commit, so that vectors stay reproducible. */
  repository: string;
  revision: string;
  /** Prepended to questions only, never to passages. */
  queryPrefix: string;
}

export interface VoyageEmbeddingModel extends BaseModel {
  provider: 'voyage';
  /** Model name in the Voyage API. */
  name: string;
  /** Encodes each passage together with the other passages of its section. */
  contextual: boolean;
  /** List price in dollars. The free allowance of an account is not taken into account. */
  pricePerMillionTokens: number;
}

export type EmbeddingModel = LocalEmbeddingModel | VoyageEmbeddingModel;

/** Adding a model means adding an entry here and a migration for its table. */
export const EMBEDDING_MODELS = {
  'bge-small-en-v1.5': {
    provider: 'local',
    repository: 'Xenova/bge-small-en-v1.5',
    revision: 'ea104dacec62c0de699686887e3f920caeb4f3e3',
    dimensions: 384,
    table: 'embeddings_bge_small_en_v1_5',
    queryPrefix: 'Represent this sentence for searching relevant passages: ',
  },
  'voyage-4-large': {
    provider: 'voyage',
    name: 'voyage-4-large',
    contextual: false,
    dimensions: 1024,
    table: 'embeddings_voyage_4_large',
    pricePerMillionTokens: 0.12,
  },
  'voyage-context-4': {
    provider: 'voyage',
    name: 'voyage-context-4',
    contextual: true,
    dimensions: 1024,
    table: 'embeddings_voyage_context_4',
    pricePerMillionTokens: 0.12,
  },
} as const satisfies Record<string, EmbeddingModel>;

export type EmbeddingModelName = keyof typeof EMBEDDING_MODELS;

export const EMBEDDING_MODEL_NAMES = Object.keys(EMBEDDING_MODELS) as [
  EmbeddingModelName,
  ...EmbeddingModelName[],
];
