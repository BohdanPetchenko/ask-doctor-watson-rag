import { setTimeout as sleep } from 'node:timers/promises';
import type { z } from 'zod';

const API_URL = 'https://api.voyageai.com/v1';
const TIMEOUT_MS = 60_000;
/** Limits are counted per minute, so the pauses add up to a little more than that. */
const RETRY_DELAYS_MS = [2_000, 4_000, 8_000, 16_000, 32_000];

/** POST with retries for temporary errors. The response is checked against the schema. */
export async function postToVoyage<T>(
  apiKey: string,
  path: string,
  body: unknown,
  schema: z.ZodType<T>,
): Promise<T> {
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
      throw new Error(`Voyage API error ${response.status}: ${reason}`);
    }
    await sleep(delay);
  }
}
