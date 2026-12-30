import { expect, it, vi } from 'vitest';
import { loadEnv } from '../src/config/env.js';
import type { EmbeddingsService } from '../src/embeddings/embeddings.service.js';
import type { ChunksRepository } from '../src/search/chunks.repository.js';
import type { RerankerClient } from '../src/search/reranker.client.js';
import { SearchService } from '../src/search/search.service.js';

const env = loadEnv({ POSTGRES_USER: 'u', POSTGRES_PASSWORD: 'p', POSTGRES_DB: 'd' });

function createService() {
  const chunks = {
    findByIds: vi.fn((ids: number[]) =>
      Promise.resolve(ids.map((chunkId) => ({ chunkId, title: 'T', label: null, content: 'x' }))),
    ),
    rankByVector: vi.fn().mockResolvedValue([1, 2]),
    rankByKeywords: vi.fn().mockResolvedValue([3, 2]),
  };
  const embeddings = { model: { table: 't' }, embedQuery: vi.fn().mockResolvedValue([0.5]) };
  const reranker = { rank: vi.fn().mockResolvedValue([2, 0, 1]) };
  const service = new SearchService(
    env,
    chunks as unknown as ChunksRepository,
    embeddings as unknown as EmbeddingsService,
    reranker as unknown as RerankerClient,
  );
  return { service, chunks, embeddings, reranker };
}

it.each([
  ['vector', [1, 2]],
  ['keyword', [3, 2]],
  ['hybrid', [2, 1]],
  // Candidates are 1, 2 and 3; the reranker puts the third one first.
  ['rerank', [3, 1]],
] as const)('ranks with the %s method and keeps to the limit', async (method, expected) => {
  const { service } = createService();
  const results = await service.search('q', 2, method);
  expect(results.map((result) => result.chunkId)).toEqual(expected);
});

it('uses the configured method by default and pays only for what it needs', async () => {
  const { service, embeddings, reranker } = createService();
  expect((await service.search('q', 1)).map((result) => result.chunkId)).toEqual([2]);
  expect(reranker.rank).not.toHaveBeenCalled();
  embeddings.embedQuery.mockClear();
  await service.search('q', 1, 'keyword');
  expect(embeddings.embedQuery).not.toHaveBeenCalled();
});
