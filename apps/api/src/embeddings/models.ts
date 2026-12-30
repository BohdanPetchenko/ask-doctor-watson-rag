export interface EmbeddingModel {
  provider: 'local';
  /** Hugging Face repository and the exact commit, so that vectors stay reproducible. */
  repository: string;
  revision: string;
  dimensions: number;
  /** Every model has its own table: vectors of different models are never comparable. */
  table: string;
  /** Prepended to questions only, never to passages. */
  queryPrefix: string;
}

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
} as const satisfies Record<string, EmbeddingModel>;

export type EmbeddingModelName = keyof typeof EMBEDDING_MODELS;

export const EMBEDDING_MODEL_NAMES = Object.keys(EMBEDDING_MODELS) as [
  EmbeddingModelName,
  ...EmbeddingModelName[],
];
