import { Inject, Injectable } from '@nestjs/common';
import type { Knex } from 'knex';
import { KNEX } from '../database/database.module.js';

@Injectable()
export class HealthRepository {
  constructor(@Inject(KNEX) private readonly knex: Knex) {}

  /** Installed pgvector version, or null if the extension is missing. */
  async findPgvectorVersion(): Promise<string | null> {
    const { rows } = await this.knex.raw<{ rows: { extversion: string }[] }>(
      "SELECT extversion FROM pg_extension WHERE extname = 'vector'",
    );
    return rows[0]?.extversion ?? null;
  }
}
