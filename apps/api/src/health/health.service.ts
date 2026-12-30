import { Inject, Injectable, Logger } from '@nestjs/common';
import type { Knex } from 'knex';
import { KNEX } from '../database/database.module.js';

export interface HealthReport {
  status: 'ok' | 'error';
  database: 'up' | 'down';
  /** Installed pgvector version, or null if the extension is missing. */
  pgvector: string | null;
}

@Injectable()
export class HealthService {
  private readonly logger = new Logger(HealthService.name);

  constructor(@Inject(KNEX) private readonly knex: Knex) {}

  async check(): Promise<HealthReport> {
    try {
      const { rows } = await this.knex.raw<{ rows: { extversion: string }[] }>(
        "SELECT extversion FROM pg_extension WHERE extname = 'vector'",
      );
      const pgvector = rows[0]?.extversion ?? null;
      return { status: pgvector ? 'ok' : 'error', database: 'up', pgvector };
    } catch (error) {
      this.logger.error('Database health check failed', error);
      return { status: 'error', database: 'down', pgvector: null };
    }
  }
}
