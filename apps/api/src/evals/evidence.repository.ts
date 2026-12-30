import { Inject, Injectable } from '@nestjs/common';
import type { Knex } from 'knex';
import { KNEX } from '../database/database.module.js';

@Injectable()
export class EvidenceRepository {
  constructor(@Inject(KNEX) private readonly knex: Knex) {}

  /** Whether the work contains the quote, and whether one chunk contains all of it. */
  async locate(work: string, quote: string): Promise<{ inText: boolean; inChunk: boolean }> {
    const { rows } = await this.knex.raw<{ rows: { in_text: boolean; in_chunk: boolean }[] }>(
      `SELECT coalesce(bool_or(strpos(s.content, :quote) > 0), false) AS in_text,
              coalesce(bool_or(EXISTS (
                SELECT 1 FROM chunks c WHERE c.section_id = s.id AND strpos(c.content, :quote) > 0
              )), false) AS in_chunk
       FROM sections s JOIN works w ON w.id = s.work_id WHERE w.title = :work`,
      { work, quote },
    );
    return { inText: rows[0]?.in_text ?? false, inChunk: rows[0]?.in_chunk ?? false };
  }
}
