import { setTimeout as sleep } from 'node:timers/promises';
import { Inject, Injectable } from '@nestjs/common';
import type { z } from 'zod';
import { ENV } from '../config/config.module.js';
import type { Env } from '../config/env.js';
import { UserFacingError } from '../user-facing-error.js';

const API_URL = 'https://api.voyageai.com/v1';
const TIMEOUT_MS = 60_000;
/** Limits are counted per minute, so the pauses add up to a little more than that. */
const RETRY_DELAYS_MS = [2_000, 4_000, 8_000, 16_000, 32_000];

@Injectable()
export class VoyageClient {
  constructor(@Inject(ENV) private readonly env: Env) {}

  /** POST with retries for temporary errors. The response is checked against the schema. */
  async post<T>(path: string, body: unknown, schema: z.ZodType<T>): Promise<T> {
    const apiKey = this.env.VOYAGE_API_KEY;
    // Checked here and not at startup: the default local model works without a key.
    if (!apiKey) {
      throw new UserFacingError('Voyage models and reranking need VOYAGE_API_KEY in .env');
    }
    for (let attempt = 0; ; attempt++) {
      const response = await fetch(`${API_URL}/${path}`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (response.ok) return schema.parse(await response.json());

      const reason = (await response.text()).slice(0, 500);
      const delay = RETRY_DELAYS_MS[attempt];
      const isTemporary = response.status === 429 || response.status >= 500;
      if (!isTemporary || delay === undefined) {
        throw new UserFacingError(`Voyage API error ${response.status}: ${reason}`);
      }
      await sleep(delay);
    }
  }
}
