import { Inject, Injectable } from '@nestjs/common';
import type { Knex } from 'knex';
import { toSql } from 'pgvector/knex';
import { KNEX } from '../database/database.module.js';

export interface ChunkToEmbed {
  id: number;
  sectionId: number;
  title: string;
  label: string | null;
  content: string;
}

/** Every model has its own table, so each method takes its name. */
@Injectable()
export class EmbeddingsRepository {
  constructor(@Inject(KNEX) private readonly knex: Knex) {}

  /** Chunks that have no vector yet, in reading order. */
  async findChunksWithoutVector(table: string, work?: string): Promise<ChunkToEmbed[]> {
    const query = this.knex('chunks as c')
      .join('sections as s', 's.id', 'c.section_id')
      .join('works as w', 'w.id', 's.work_id')
      .leftJoin(`${table} as e`, 'e.chunk_id', 'c.id')
      .whereNull('e.chunk_id')
      .orderBy(['c.section_id', 'c.char_start'])
      .select<ChunkToEmbed[]>(
        'c.id',
        'c.section_id as sectionId',
        'w.title',
        's.label',
        'c.content',
      );
    if (work) void query.where('w.title', work);
    return query;
  }

  async insert(table: string, vectors: { chunkId: number; vector: number[] }[]): Promise<void> {
    await this.knex(table).insert(
      vectors.map(({ chunkId, vector }) => ({ chunk_id: chunkId, embedding: toSql(vector) })),
    );
  }

  async clear(table: string): Promise<void> {
    await this.knex(table).truncate();
  }

  async count(table: string): Promise<{ chunks: number; vectors: number }> {
    const { rows } = await this.knex.raw<{ rows: { chunks: number; vectors: number }[] }>(
      'SELECT (SELECT count(*)::int FROM chunks) AS chunks, (SELECT count(*)::int FROM ??) AS vectors',
      [table],
    );
    return rows[0] ?? { chunks: 0, vectors: 0 };
  }
}
