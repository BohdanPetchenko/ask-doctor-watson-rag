import { expect, it, vi } from 'vitest';
import type {
  ChunkToEmbed,
  EmbeddingsRepository,
} from '../src/embeddings/embeddings.repository.js';
import { EmbeddingsService } from '../src/embeddings/embeddings.service.js';
import { EMBEDDING_MODELS } from '../src/embeddings/models.js';

const model = EMBEDDING_MODELS['bge-small-en-v1.5'];
const chunks: ChunkToEmbed[] = Array.from({ length: 20 }, (_, i) => ({
  id: 100 + i,
  sectionId: 1,
  title: 'T',
  label: null,
  content: `text ${i}`,
}));

function createService() {
  const provider = {
    model,
    tokensUsed: 0,
    embedQuery: vi.fn(),
    // The vector repeats the number in the text, so a mix-up is visible.
    embedPassages: vi.fn((passages: string[]) =>
      Promise.resolve(passages.map((passage) => [Number(/text (\d+)/.exec(passage)?.[1])])),
    ),
  };
  const repository = {
    insert: vi.fn<EmbeddingsRepository['insert']>().mockResolvedValue(undefined),
    count: vi.fn(),
  };
  const service = new EmbeddingsService(provider, repository as unknown as EmbeddingsRepository);
  return { service, provider, repository };
}

it('saves every batch with the right chunk ids in the table of the model', async () => {
  const { service, repository } = createService();
  const progress: number[] = [];
  await service.embedChunks(chunks, (done) => progress.push(done));
  expect(progress).toEqual([16, 20]);
  expect(repository.insert.mock.calls.every(([table]) => table === model.table)).toBe(true);
  expect(repository.insert.mock.calls.flatMap(([, rows]) => rows)).toEqual(
    chunks.map(({ id }, i) => ({ chunkId: id, vector: [i] })),
  );
});

it('keeps finished batches when a later one fails, and saves no incomplete batch', async () => {
  const { service, provider, repository } = createService();
  provider.embedPassages
    .mockResolvedValueOnce(Array.from({ length: 16 }, () => [1]))
    .mockResolvedValueOnce([[1]]);
  await expect(service.embedChunks(chunks, () => {})).rejects.toThrow('No vector for chunk 117');
  expect(repository.insert).toHaveBeenCalledTimes(1);
});

it('tells which command is missing before a search', async () => {
  const { service, repository } = createService();
  repository.count.mockResolvedValueOnce({ chunks: 0, vectors: 0 });
  await expect(service.assertFullyEmbedded()).rejects.toThrow('npm run ingest');
  repository.count.mockResolvedValueOnce({ chunks: 5, vectors: 4 });
  await expect(service.assertFullyEmbedded()).rejects.toThrow('npm run embed');
  repository.count.mockResolvedValueOnce({ chunks: 5, vectors: 5 });
  await expect(service.assertFullyEmbedded()).resolves.toBeUndefined();
});

it('gives every model a table of its own', () => {
  const tables = Object.values(EMBEDDING_MODELS).map(({ table }) => table);
  expect(new Set(tables).size).toBe(tables.length);
});
