export const SEARCH_METHODS = ['hybrid', 'keyword', 'vector', 'rerank'] as const;

export type SearchMethod = (typeof SEARCH_METHODS)[number];
