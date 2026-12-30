import type { INestApplication } from '@nestjs/common';
import { Logger } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { App } from 'supertest/types.js';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { KNEX } from '../src/database/database.module.js';
import { HealthController } from '../src/health/health.controller.js';
import { HealthRepository } from '../src/health/health.repository.js';
import { HealthService } from '../src/health/health.service.js';

describe('GET /health', () => {
  const raw = vi.fn();
  let app: INestApplication<App>;

  beforeEach(async () => {
    raw.mockReset();
    vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    const module = await Test.createTestingModule({
      controllers: [HealthController],
      providers: [HealthService, HealthRepository, { provide: KNEX, useValue: { raw } }],
    }).compile();
    app = module.createNestApplication();
    await app.init();
  });

  afterEach(async () => {
    await app.close();
    vi.restoreAllMocks();
  });

  it('reports the pgvector version', async () => {
    raw.mockResolvedValue({ rows: [{ extversion: '1.0.0' }] });
    await request(app.getHttpServer())
      .get('/health')
      .expect(200, { status: 'ok', database: 'up', pgvector: '1.0.0' });
  });

  it('returns 503 when the extension is missing', async () => {
    raw.mockResolvedValue({ rows: [] });
    await request(app.getHttpServer())
      .get('/health')
      .expect(503, { status: 'error', database: 'up', pgvector: null });
  });

  it('returns 503 without error details when the database is down', async () => {
    raw.mockRejectedValue(new Error('connection refused'));
    const response = await request(app.getHttpServer()).get('/health').expect(503);
    expect(response.body).toEqual({ status: 'error', database: 'down', pgvector: null });
  });
});
