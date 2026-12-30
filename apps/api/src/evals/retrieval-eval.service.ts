import { Inject, Injectable } from '@nestjs/common';
import { ENV } from '../config/config.module.js';
import type { Env } from '../config/env.js';
import { CorpusService } from '../corpus/corpus.service.js';
import { EmbeddingsService } from '../embeddings/embeddings.service.js';
import type { SearchMethod } from '../search/search-method.js';
import { RERANK_CANDIDATES, SearchService } from '../search/search.service.js';
import { QuestionsService } from './questions.service.js';
import {
  type RetrievalOutcome,
  scoreRetrieval,
  SEARCH_DEPTH,
  summarize,
} from './retrieval-metrics.js';
import type { RetrievalRun } from './retrieval-runs.js';
import { RunsRepository } from './runs.repository.js';

export interface RetrievalReport {
  run: RetrievalRun;
  previous: RetrievalRun | null;
  fileName: string;
}

@Injectable()
export class RetrievalEvalService {
  constructor(
    @Inject(ENV) private readonly env: Env,
    private readonly questions: QuestionsService,
    private readonly corpus: CorpusService,
    private readonly embeddings: EmbeddingsService,
    private readonly search: SearchService,
    private readonly runs: RunsRepository,
  ) {}

  /** Runs every answerable question through the search and saves the result. */
  async run(method: SearchMethod = this.env.SEARCH_METHOD): Promise<RetrievalReport> {
    const startedAt = new Date().toISOString();
    await this.embeddings.assertFullyEmbedded();
    const { questions, hash } = await this.questions.loadVerified();

    const outcomes: RetrievalOutcome[] = [];
    for (const question of questions) {
      // Questions without an answer in the stories have nothing to find.
      if (question.evidence.length === 0) continue;
      const query = question.standalone ?? question.question;
      const results = await this.search.search(query, SEARCH_DEPTH, method);
      outcomes.push(scoreRetrieval(question, results));
    }

    const categories = [...new Set(outcomes.map((outcome) => outcome.category))];
    const run: RetrievalRun = {
      startedAt,
      gitCommit: process.env.GIT_COMMIT || 'unknown',
      datasetHash: hash,
      embeddingModel: this.env.EMBEDDING_MODEL,
      chunking: await this.corpus.getChunking(),
      search: {
        method,
        depth: SEARCH_DEPTH,
        ...(method === 'rerank' && {
          reranker: this.env.RERANK_MODEL,
          rerankCandidates: RERANK_CANDIDATES,
        }),
      },
      metrics: summarize(outcomes),
      metricsByCategory: Object.fromEntries(
        categories.map((name) => [name, summarize(outcomes.filter((o) => o.category === name))]),
      ),
      outcomes,
    };
    const previous = await this.runs.findLatest();
    return { run, previous, fileName: await this.runs.save(run) };
  }
}
