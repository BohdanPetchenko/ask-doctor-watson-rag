import { z } from 'zod';
import type { Env } from '../config/env.js';
import { postToVoyage } from '../voyage/voyage-client.js';

const responseSchema = z.object({
  data: z.array(z.object({ index: z.number(), relevance_score: z.number() })),
  usage: z.object({ total_tokens: z.number() }),
});

/**
 * Reads the question together with each passage. That is more exact than comparing two vectors made
 * separately, but too slow and expensive for the whole corpus, so it only orders candidates.
 */
export class Reranker {
  tokensUsed = 0;

  constructor(
    readonly model: string,
    private readonly apiKey: string,
  ) {}

  /** Positions of the passages in the input, best match first. */
  async rank(question: string, passages: string[]): Promise<number[]> {
    if (passages.length === 0) return [];
    const body = { model: this.model, query: question, documents: passages, truncation: false };
    const { data, usage } = await postToVoyage(this.apiKey, 'rerank', body, responseSchema);
    this.tokensUsed += usage.total_tokens;
    return data
      .sort((a, b) => b.relevance_score - a.relevance_score || a.index - b.index)
      .map(({ index }) => index);
  }
}

export function createReranker(env: Env): Reranker {
  if (!env.VOYAGE_API_KEY) throw new Error('Search method "rerank" needs VOYAGE_API_KEY in .env');
  return new Reranker(env.RERANK_MODEL, env.VOYAGE_API_KEY);
}
