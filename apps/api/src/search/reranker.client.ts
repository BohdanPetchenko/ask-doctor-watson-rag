import { Inject, Injectable } from '@nestjs/common';
import { z } from 'zod';
import { ENV } from '../config/config.module.js';
import type { Env } from '../config/env.js';
import { VoyageClient } from '../voyage/voyage.client.js';

const responseSchema = z.object({
  data: z.array(z.object({ index: z.number(), relevance_score: z.number() })),
  usage: z.object({ total_tokens: z.number() }),
});

/**
 * Reads the question together with each passage. That is more exact than comparing two vectors made
 * separately, but too slow and expensive for the whole corpus, so it only orders candidates.
 */
@Injectable()
export class RerankerClient {
  tokensUsed = 0;

  constructor(
    @Inject(ENV) private readonly env: Env,
    private readonly voyage: VoyageClient,
  ) {}

  /** Positions of the passages in the input, best match first. */
  async rank(question: string, passages: string[]): Promise<number[]> {
    if (passages.length === 0) return [];
    const body = {
      model: this.env.RERANK_MODEL,
      query: question,
      documents: passages,
      truncation: false,
    };
    const { data, usage } = await this.voyage.post('rerank', body, responseSchema);
    this.tokensUsed += usage.total_tokens;
    return data
      .sort((a, b) => b.relevance_score - a.relevance_score || a.index - b.index)
      .map(({ index }) => index);
  }
}
