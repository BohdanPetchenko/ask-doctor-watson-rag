import { Inject, Injectable } from '@nestjs/common';
import type { Knex } from 'knex';
import 'pgvector/knex';
import { KNEX } from '../database/database.module.js';
import type { PassageRange } from './merge-passages.js';

export interface SearchResult {
  chunkId: number;
  title: string;
  collection: string | null;
  label: string | null;
  content: string;
}

@Injectable()
export class ChunksRepository {
  constructor(@Inject(KNEX) private readonly knex: Knex) {}

  /** Results in the order of the ids. */
  async findByIds(ids: number[]): Promise<SearchResult[]> {
    const rows = await this.knex('chunks as c')
      .join('sections as s', 's.id', 'c.section_id')
      .join('works as w', 'w.id', 's.work_id')
      .whereIn('c.id', ids)
      .select<SearchResult[]>('c.id as chunkId', 'w.title', 'w.collection', 's.label', 'c.content');
    return rows.sort((a, b) => ids.indexOf(a.chunkId) - ids.indexOf(b.chunkId));
  }

  /** Each chunk with up to `neighbours` chunks before and after it, in the order of the ids. */
  async findRanges(ids: number[], neighbours: number): Promise<PassageRange[]> {
    const rows = await this.knex('chunks as c')
      .join('chunks as n', (join) =>
        join
          .on('n.section_id', 'c.section_id')
          .andOn(this.knex.raw('abs(n.position - c.position) <= ?', [neighbours])),
      )
      .join('sections as s', 's.id', 'c.section_id')
      .join('works as w', 'w.id', 's.work_id')
      .whereIn('c.id', ids)
      .groupBy('c.id', 's.id', 'w.id')
      .min('n.char_start as start')
      .max('n.char_end as end')
      .select<PassageRange[]>(
        'c.id as chunkId',
        'w.title',
        'w.collection',
        's.label',
        's.id as sectionId',
        's.content as sectionContent',
      );
    return rows.sort((a, b) => ids.indexOf(a.chunkId) - ids.indexOf(b.chunkId));
  }

  /** Chunk ids, nearest first. `table` holds the vectors of the model that made `vector`. */
  rankByVector(table: string, vector: number[], limit: number): Promise<number[]> {
    // No vector index on purpose: a scan of a few thousand rows is fast and exact.
    return this.knex(table)
      .orderBy([{ column: this.knex.cosineDistance('embedding', vector) }, { column: 'chunk_id' }])
      .limit(limit)
      .pluck<number[]>('chunk_id');
  }

  /**
   * BM25 with its usual constants, k1 = 1.2 and b = 0.75. PostgreSQL's own ts_rank does not know
   * that "Persian" is rare and "Holmes" is on every page, and here that matters most.
   */
  async rankByKeywords(question: string, limit: number): Promise<number[]> {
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
      { question, limit },
    );
    return rows.map((row) => row.id);
  }
}
