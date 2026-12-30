import { Inject, Injectable } from '@nestjs/common';
import { ENV } from '../config/config.module.js';
import type { Env } from '../config/env.js';
import { EmbeddingsService } from '../embeddings/embeddings.service.js';
import { toPassage } from '../embeddings/passage.js';
import { ChunksRepository, type SearchResult } from './chunks.repository.js';
import { fuseRankings } from './fuse-rankings.js';
import { mergePassages } from './merge-passages.js';
import { RerankerClient } from './reranker.client.js';
import type { SearchMethod } from './search-method.js';

/** How many candidates each method contributes to the hybrid ranking. */
const CANDIDATES = 50;

/** How many candidates each method hands to the reranker, which bills for every token it reads. */
export const RERANK_CANDIDATES = 30;

/** Finds the passages that best match a question. Shared by the chat and the evals. */
@Injectable()
export class SearchService {
  constructor(
    @Inject(ENV) private readonly env: Env,
    private readonly chunks: ChunksRepository,
    private readonly embeddings: EmbeddingsService,
    private readonly reranker: RerankerClient,
  ) {}

  /** Tokens billed for reranking so far. */
  get rerankTokensUsed(): number {
    return this.reranker.tokensUsed;
  }

  /** Best match first. The evals pass a method to compare it with the configured one. */
  async search(
    question: string,
    limit: number,
    method: SearchMethod = this.env.SEARCH_METHOD,
  ): Promise<SearchResult[]> {
    return this.chunks.findByIds((await this.rank(question, method)).slice(0, limit));
  }

  /**
   * The best chunks together with the text around them. Small chunks are easier to find, but the fact
   * is often in the next paragraph of the scene. May return fewer passages than chunks.
   */
  async searchWithContext(
    question: string,
    limit: number,
    neighbours: number,
  ): Promise<SearchResult[]> {
    const ids = (await this.rank(question, this.env.SEARCH_METHOD)).slice(0, limit);
    return mergePassages(await this.chunks.findRanges(ids, neighbours));
  }

  private async rank(question: string, method: SearchMethod): Promise<number[]> {
    switch (method) {
      case 'vector':
        return this.rankByVector(question);
      case 'keyword':
        return this.rankByKeywords(question);
      case 'hybrid':
        return fuseRankings(await this.rankByBoth(question));
      case 'rerank':
        return this.rankWithReranker(question);
    }
  }

  private async rankWithReranker(question: string): Promise<number[]> {
    const rankings = await this.rankByBoth(question);
    const candidates = await this.chunks.findByIds([
      ...new Set(rankings.flatMap((ids) => ids.slice(0, RERANK_CANDIDATES))),
    ]);
    const order = await this.reranker.rank(question, candidates.map(toPassage));
    return order.flatMap((index) => candidates[index]?.chunkId ?? []);
  }

  private rankByBoth(question: string): Promise<number[][]> {
    return Promise.all([this.rankByVector(question), this.rankByKeywords(question)]);
  }

  private async rankByVector(question: string): Promise<number[]> {
    const vector = await this.embeddings.embedQuery(question);
    return this.chunks.rankByVector(this.embeddings.model.table, vector, CANDIDATES);
  }

  private rankByKeywords(question: string): Promise<number[]> {
    return this.chunks.rankByKeywords(question, CANDIDATES);
  }
}
