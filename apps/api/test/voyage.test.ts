import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { loadEnv } from '../src/config/env.js';
import { createEmbeddingProvider } from '../src/embeddings/embedding-provider.js';
import { toBatches } from '../src/embeddings/batches.js';
import type { ChunkToEmbed } from '../src/embeddings/embeddings.repository.js';
import { EMBEDDING_MODELS } from '../src/embeddings/models.js';
import { RerankerClient } from '../src/search/reranker.client.js';
import { VoyageEmbeddingProvider } from '../src/embeddings/voyage-embedding-provider.js';
import { VoyageClient } from '../src/voyage/voyage.client.js';

const envWithKey = (VOYAGE_API_KEY: string, EMBEDDING_MODEL?: string) =>
  loadEnv({
    POSTGRES_USER: 'u',
    POSTGRES_PASSWORD: 'p',
    POSTGRES_DB: 'd',
    VOYAGE_API_KEY,
    EMBEDDING_MODEL,
  });
const client = (key: string) => new VoyageClient(envWithKey(key));

const fetchMock = vi.fn<typeof fetch>();
const requestBody = () =>
  JSON.parse(fetchMock.mock.lastCall?.[1]?.body as string) as Record<string, unknown>;

beforeEach(() => vi.stubGlobal('fetch', fetchMock));
afterEach(() => {
  fetchMock.mockReset();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

const plain = { data: [{ index: 0, embedding: [1] }], usage: { total_tokens: 3 } };

it('marks questions and passages, restores their order and counts tokens', async () => {
  const provider = new VoyageEmbeddingProvider(EMBEDDING_MODELS['voyage-4-large'], client('key'));
  fetchMock.mockResolvedValueOnce(Response.json(plain));
  expect(await provider.embedQuery('q')).toEqual([1]);
  expect(requestBody()).toMatchObject({ input: ['q'], input_type: 'query' });

  const data = [
    { index: 1, embedding: [2] },
    { index: 0, embedding: [1] },
  ];
  fetchMock.mockResolvedValueOnce(Response.json({ data, usage: { total_tokens: 4 } }));
  expect(await provider.embedPassages(['a', 'b'])).toEqual([[1], [2]]);
  expect(requestBody()).toMatchObject({ input: ['a', 'b'], input_type: 'document' });
  expect(provider.tokensUsed).toBe(7);
});

it('sends the passages of a section as one group to a contextual model', async () => {
  const provider = new VoyageEmbeddingProvider(EMBEDDING_MODELS['voyage-context-4'], client('key'));
  const vectors = ['a', 'b'].map((_, index) => ({ index, embedding: [index] }));
  fetchMock.mockResolvedValueOnce(
    Response.json({ data: [{ index: 0, data: vectors }], usage: { total_tokens: 2 } }),
  );
  expect(await provider.embedPassages(['a', 'b'])).toEqual([[0], [1]]);
  expect(fetchMock.mock.lastCall?.[0]).toMatch(/\/contextualizedembeddings$/);
  expect(requestBody()).toMatchObject({ inputs: [['a', 'b']] });
});

it('retries temporary errors only, and never shows the key', async () => {
  vi.useFakeTimers();
  const provider = new VoyageEmbeddingProvider(
    EMBEDDING_MODELS['voyage-4-large'],
    client('secret-key'),
  );
  fetchMock
    .mockResolvedValueOnce(new Response('slow down', { status: 429 }))
    .mockResolvedValueOnce(Response.json(plain));
  const result = provider.embedQuery('q');
  await vi.runAllTimersAsync();
  expect(await result).toEqual([1]);

  fetchMock.mockReset();
  fetchMock.mockResolvedValueOnce(new Response('bad key', { status: 401 }));
  const error = await provider.embedQuery('q').catch((e: unknown) => String(e));
  expect(error).toContain('401: bad key');
  expect(error).not.toContain('secret-key');
  expect(fetchMock).toHaveBeenCalledTimes(1);
});

it('returns reranked positions, best first, whatever order the API uses', async () => {
  const reranker = new RerankerClient(envWithKey('key'), client('key'));
  const data = [
    { index: 0, relevance_score: 0.1 },
    { index: 1, relevance_score: 0.9 },
  ];
  fetchMock.mockResolvedValueOnce(Response.json({ data, usage: { total_tokens: 5 } }));
  expect(await reranker.rank('q', ['a', 'b'])).toEqual([1, 0]);
  expect(requestBody()).toMatchObject({ model: 'rerank-3', query: 'q', documents: ['a', 'b'] });
  expect(reranker.tokensUsed).toBe(5);
});

it('needs a key only for Voyage models', async () => {
  const create = (name?: string) => createEmbeddingProvider(envWithKey('', name), client(''));
  expect(create().model.provider).toBe('local');
  await expect(create('voyage-4-large').embedQuery('q')).rejects.toThrow('VOYAGE_API_KEY');
  expect(fetchMock).not.toHaveBeenCalled();
});

it('keeps sections whole for a contextual model and splits by size otherwise', () => {
  const chunks: ChunkToEmbed[] = Array.from({ length: 130 }, (_, id) => {
    return { id, sectionId: id < 129 ? 1 : 2, title: 'T', label: null, content: 'x' };
  });
  const sizes = (name: keyof typeof EMBEDDING_MODELS) =>
    toBatches(chunks, EMBEDDING_MODELS[name]).map((batch) => batch.length);
  expect(sizes('voyage-context-4')).toEqual([129, 1]);
  expect(sizes('voyage-4-large')).toEqual([128, 2]);
});
