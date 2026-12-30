import { Inject, Injectable } from '@nestjs/common';
import type { Knex } from 'knex';
import { KNEX } from '../database/database.module.js';
import type { ChunkingConfig } from './chunk.js';

export interface CorpusRows {
  works: object[];
  sections: object[];
  chunks: object[];
}

export interface ChunkSample {
  id: number;
  title: string;
  collection: string | null;
  label: string | null;
  position: number;
  char_start: number;
  char_end: number;
  word_count: number;
  content: string;
}

@Injectable()
export class CorpusRepository {
  constructor(@Inject(KNEX) private readonly knex: Knex) {}

  /** Replaces the whole corpus in one transaction, so readers never see a partial one. */
  async replace(rows: CorpusRows, chunking: ChunkingConfig): Promise<void> {
    await this.knex.transaction(async (trx) => {
      await trx('works').delete();
      await trx('corpus_info').delete();
      await trx('corpus_info').insert({ chunking: JSON.stringify(chunking) });
      await trx.batchInsert('works', rows.works, 500);
      await trx.batchInsert('sections', rows.sections, 500);
      await trx.batchInsert('chunks', rows.chunks, 500);
      await trx.raw(`
        INSERT INTO chunk_terms (term, chunk_id, frequency)
        SELECT t.lexeme, c.id, cardinality(t.positions)
        FROM chunks c CROSS JOIN LATERAL unnest(to_tsvector('english', c.content)) t`);
    });
  }

  /** Settings the stored chunks were made with. */
  async findChunking(): Promise<unknown> {
    const info = await this.knex('corpus_info').first<{ chunking: unknown } | undefined>(
      'chunking',
    );
    return info?.chunking;
  }

  async findChunkStats(): Promise<object[]> {
    const { rows } = await this.knex.raw<{ rows: object[] }>(`
      SELECT count(*)::int AS chunks, min(word_count) AS min_words,
             percentile_cont(0.5) WITHIN GROUP (ORDER BY word_count) AS median_words,
             max(word_count) AS max_words
      FROM chunks`);
    return rows;
  }

  /** The given chunks, or a few random ones when there are no ids. */
  async findSamples(ids: number[], randomCount: number): Promise<ChunkSample[]> {
    const query = this.knex('chunks as c')
      .join('sections as s', 's.id', 'c.section_id')
      .join('works as w', 'w.id', 's.work_id')
      .select<ChunkSample[]>('c.*', 's.label', 'w.title', 'w.collection');
    return ids.length
      ? query.whereIn('c.id', ids).orderBy('c.id')
      : query.orderByRaw('random()').limit(randomCount);
  }
}
