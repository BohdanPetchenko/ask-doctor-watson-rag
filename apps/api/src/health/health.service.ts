import { Injectable, Logger } from '@nestjs/common';
import { HealthRepository } from './health.repository.js';

export interface HealthReport {
  status: 'ok' | 'error';
  database: 'up' | 'down';
  /** Installed pgvector version, or null if the extension is missing. */
  pgvector: string | null;
}

@Injectable()
export class HealthService {
  private readonly logger = new Logger(HealthService.name);

  constructor(private readonly repository: HealthRepository) {}

  async check(): Promise<HealthReport> {
    try {
      const pgvector = await this.repository.findPgvectorVersion();
      return { status: pgvector ? 'ok' : 'error', database: 'up', pgvector };
    } catch (error) {
      this.logger.error('Database health check failed', error);
      return { status: 'error', database: 'down', pgvector: null };
    }
  }
}
