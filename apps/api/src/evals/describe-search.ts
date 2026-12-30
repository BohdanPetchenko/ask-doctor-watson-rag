import type { Env } from '../config/env.js';
import type { SearchMethod } from '../search/search-method.js';
import { RERANK_CANDIDATES } from '../search/search.service.js';

/** Search settings as they are recorded in a run. */
export function describeSearch(method: SearchMethod, depth: number, env: Env): object {
  return {
    method,
    depth,
    ...(method === 'rerank' && {
      reranker: env.RERANK_MODEL,
      rerankCandidates: RERANK_CANDIDATES,
    }),
  };
}
