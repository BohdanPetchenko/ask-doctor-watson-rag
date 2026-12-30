import type { Knex } from 'knex';
import 'pgvector/knex';
import type { EmbeddingProvider } from '../embeddings/embedding-provider.js';
import { toPassage } from '../embeddings/passage.js';
import { fuseRankings } from './fuse-rankings.js';
import type { Reranker } from './reranker.js';
import type { SearchMethod } from './search-method.js';

export interface SearchResult {
  chunkId: number;
  title: string;
  collection: string | null;
  label: string | null;
  content: string;
}

/** How many candidates each method contributes to the hybrid ranking. */
const CANDIDATES = 50;

/** How many candidates each method hands to the reranker, which bills for every token it reads. */
export const RERANK_CANDIDATES = 30;

/** Finds the passages that best match a question. Shared by the chat and the evals. */
export class SearchService {
  constructor(
    private readonly knex: Knex,
    private readonly embeddings: EmbeddingProvider,
    private readonly method: SearchMethod,
    private readonly reranker?: Reranker,
  ) {}

  /** Best match first. */
  async search(question: string, limit: number): Promise<SearchResult[]> {
    return this.load((await this.rank(question)).slice(0, limit));
  }

  /** Results in the order of the ids. */
  private async load(ids: number[]): Promise<SearchResult[]> {
    const rows = await this.knex('chunks as c')
      .join('sections as s', 's.id', 'c.section_id')
      .join('works as w', 'w.id', 's.work_id')
      .whereIn('c.id', ids)
      .select<SearchResult[]>('c.id as chunkId', 'w.title', 'w.collection', 's.label', 'c.content');
    return rows.sort((a, b) => ids.indexOf(a.chunkId) - ids.indexOf(b.chunkId));
  }

  private async rank(question: string): Promise<number[]> {
    switch (this.method) {
      case 'vector':
        return this.rankByVector(question);
      case 'keyword':
        return this.rankByKeywords(question);
      case 'hybrid':
        return fuseRankings(
          await Promise.all([this.rankByVector(question), this.rankByKeywords(question)]),
        );
      case 'rerank':
        return this.rankWithReranker(question);
    }
  }

  private async rankWithReranker(question: string): Promise<number[]> {
    if (!this.reranker) throw new Error('Search method "rerank" needs a reranker');
    const rankings = await Promise.all([
      this.rankByVector(question),
      this.rankByKeywords(question),
    ]);
    const candidates = await this.load([
      ...new Set(rankings.flatMap((ids) => ids.slice(0, RERANK_CANDIDATES))),
    ]);
    const order = await this.reranker.rank(question, candidates.map(toPassage));
    return order.flatMap((index) => candidates[index]?.chunkId ?? []);
  }

  private async rankByVector(question: string): Promise<number[]> {
    const vector = await this.embeddings.embedQuery(question);
    // No vector index on purpose: a scan of a few thousand rows is fast and exact.
    return this.knex(this.embeddings.model.table)
      .orderBy([{ column: this.knex.cosineDistance('embedding', vector) }, { column: 'chunk_id' }])
      .limit(CANDIDATES)
      .pluck<number[]>('chunk_id');
  }

  /**
   * BM25 with its usual constants, k1 = 1.2 and b = 0.75. PostgreSQL's own ts_rank does not know
   * that "Persian" is rare and "Holmes" is on every page, and here that matters most.
   */
  private async rankByKeywords(question: string): Promise<number[]> {
    const { rows } = await this.knex.raw<{ rows: { id: number }[] }>(
      `WITH query AS (
         SELECT unnest(tsvector_to_array(to_tsvector('english', :question))) AS term
       ), corpus AS (
         SELECT count(*)::float AS size, avg(word_count)::float AS average_length FROM chunks
       ), idf AS (
         SELECT term, ln(1 + (size - count(*) + 0.5) / (count(*) + 0.5)) AS weight
         FROM chunk_terms JOIN query USING (term) CROSS JOIN corpus
         GROUP BY term, size
       )
       SELECT c.id
       FROM chunk_terms t
       JOIN idf USING (term)
       JOIN chunks c ON c.id = t.chunk_id
       CROSS JOIN corpus
       GROUP BY c.id
       ORDER BY sum(weight * frequency * 2.2 /
                    (frequency + 1.2 * (0.25 + 0.75 * c.word_count / average_length))) DESC, c.id
       LIMIT :limit`,
      { question, limit: CANDIDATES },
    );
    return rows.map((row) => row.id);
  }
}
