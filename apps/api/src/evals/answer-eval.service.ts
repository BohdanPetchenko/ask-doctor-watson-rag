import { createHash } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { AnswersService } from '../answers/answers.service.js';
import { SYSTEM_PROMPT } from '../answers/prompt.js';
import { QuestionRewriterService } from '../chat/question-rewriter.service.js';
import { REWRITE_PROMPT } from '../chat/rewrite-prompt.js';
import type { ClaudeUsage } from '../claude/claude.client.js';
import { costInDollars } from '../claude/pricing.js';
import { ENV } from '../config/config.module.js';
import type { Env } from '../config/env.js';
import { CorpusService } from '../corpus/corpus.service.js';
import { EmbeddingsService } from '../embeddings/embeddings.service.js';
import { SearchService } from '../search/search.service.js';
import { type AnswerOutcome, summarizeAnswers } from './answer-metrics.js';
import type { AnswerRun, TokenCount } from './answer-runs.js';
import type { EvalQuestion } from './dataset.js';
import { describeSearch } from './describe-search.js';
import { JUDGE_TEXTS } from './judge-prompt.js';
import { JudgeService } from './judge.service.js';
import { QuestionsService } from './questions.service.js';
import { findFactRanks } from './retrieval-metrics.js';
import { RunsRepository } from './runs.repository.js';

/** Few enough to stay within the rate limits of a new account. */
const CONCURRENCY = 3;

export interface AnswerReport {
  run: AnswerRun;
  /** Questions without a grade because a request failed. */
  failures: { id: string; error: unknown }[];
  /** Only complete runs are saved and compared, so both are null for a part of the questions. */
  previous: AnswerRun | null;
  fileName: string | null;
}

@Injectable()
export class AnswerEvalService {
  constructor(
    @Inject(ENV) private readonly env: Env,
    private readonly questions: QuestionsService,
    private readonly corpus: CorpusService,
    private readonly embeddings: EmbeddingsService,
    private readonly search: SearchService,
    private readonly rewriter: QuestionRewriterService,
    private readonly answers: AnswersService,
    private readonly judge: JudgeService,
    private readonly runs: RunsRepository,
  ) {}

  /** Rough estimate for Claude in dollars, null when a price is not known. */
  async estimateCost(ids?: string[]): Promise<{ questions: number; cost: number | null }> {
    const { length } = ids ?? (await this.questions.loadVerified()).questions;
    // About 1,200 tokens of prompt, 400 for a found chunk and 200 for each chunk around it, because
    // passages often overlap.
    const { ANSWER_PASSAGES, ANSWER_NEIGHBOURS, ANSWER_MODEL, JUDGE_MODEL } = this.env;
    const input_tokens = 1_200 + ANSWER_PASSAGES * (400 + 2 * ANSWER_NEIGHBOURS * 200);
    const cost = addCosts(
      costInDollars(ANSWER_MODEL, { input_tokens, output_tokens: 1_000 }),
      costInDollars(JUDGE_MODEL, { input_tokens, output_tokens: 500 }),
    );
    return { questions: length, cost: cost === null ? null : cost * length };
  }

  /** Answers and grades the given questions, or all of them. */
  async run(ids?: string[]): Promise<AnswerReport> {
    const startedAt = new Date().toISOString();
    await this.embeddings.assertFullyEmbedded();
    const { questions, hash } = await this.questions.loadVerified();
    const selected = ids ? await this.questions.getByIds(ids) : questions;

    const graded: Graded[] = [];
    const failures: AnswerReport['failures'] = [];
    // One failed request must not waste the answers that are already paid for.
    await forEachConcurrently(selected, CONCURRENCY, async (question) => {
      try {
        graded.push(await this.grade(question));
      } catch (error) {
        failures.push({ id: question.id, error });
      }
    });
    const order = new Map(selected.map(({ id }, index) => [id, index]));
    graded.sort((a, b) => (order.get(a.outcome.id) ?? 0) - (order.get(b.outcome.id) ?? 0));

    const run = await this.toRun(startedAt, hash, graded);
    if (ids || failures.length) return { run, failures, previous: null, fileName: null };
    const previous = await this.runs.findLatest('answers');
    return { run, failures, previous, fileName: await this.runs.save('answers', run) };
  }

  private async grade(question: EvalQuestion): Promise<Graded> {
    // The same path as in the chat. The judge still sees the reference wording.
    const history = question.history ?? [];
    const asked = await this.rewriter.rewrite(history, question.question);
    const answer = await this.answers.ask(asked.question);
    const { verdict, usage } = await this.judge.judge(question, answer.passages, answer.text);
    const ranks = findFactRanks(question.evidence, answer.passages);
    return {
      outcome: {
        id: question.id,
        category: question.category,
        ...(asked.usage && { rewritten: asked.question }),
        answer: answer.text,
        ...verdict,
        quotes: answer.citations.map((citation) => citation.quote),
        rejectedQuotes: answer.rejectedCitations,
        factsInPassages: ranks.filter(Number.isFinite).length,
        factsTotal: ranks.length,
      },
      answerUsage: asked.usage ? addUsage(asked.usage, answer.usage) : answer.usage,
      judgeUsage: usage,
    };
  }

  private async toRun(
    startedAt: string,
    datasetHash: string,
    graded: Graded[],
  ): Promise<AnswerRun> {
    const outcomes = graded.map(({ outcome }) => outcome);
    const answerUsage = graded.map((item) => item.answerUsage);
    const judgeUsage = graded.map((item) => item.judgeUsage);
    const categories = [...new Set(outcomes.map((outcome) => outcome.category))];
    return {
      startedAt,
      gitCommit: process.env.GIT_COMMIT || 'unknown',
      datasetHash,
      embeddingModel: this.env.EMBEDDING_MODEL,
      chunking: await this.corpus.getChunking(),
      search: {
        ...describeSearch(this.env.SEARCH_METHOD, this.env.ANSWER_PASSAGES, this.env),
        neighbours: this.env.ANSWER_NEIGHBOURS,
      },
      answers: {
        model: this.env.ANSWER_MODEL,
        effort: this.env.ANSWER_EFFORT,
        promptHash: shortHash(SYSTEM_PROMPT),
      },
      rewrite: {
        model: this.env.REWRITE_MODEL,
        effort: this.env.REWRITE_EFFORT,
        promptHash: shortHash(REWRITE_PROMPT),
      },
      judge: {
        model: this.env.JUDGE_MODEL,
        effort: this.env.JUDGE_EFFORT,
        promptHash: shortHash(JUDGE_TEXTS),
      },
      metrics: summarizeAnswers(outcomes),
      metricsByCategory: Object.fromEntries(
        categories.map((name) => [
          name,
          summarizeAnswers(outcomes.filter((outcome) => outcome.category === name)),
        ]),
      ),
      tokens: {
        answers: countTokens(answerUsage),
        judge: countTokens(judgeUsage),
        embedding: this.embeddings.tokensUsed,
        rerank: this.search.rerankTokensUsed,
      },
      cost: {
        answers: addCosts(...answerUsage.map((usage) => usage.cost)),
        judge: addCosts(...judgeUsage.map((usage) => usage.cost)),
      },
      outcomes,
    };
  }
}

interface Graded {
  outcome: AnswerOutcome;
  answerUsage: ClaudeUsage;
  judgeUsage: ClaudeUsage;
}

async function forEachConcurrently<T>(
  items: T[],
  limit: number,
  task: (item: T) => Promise<void>,
): Promise<void> {
  const queue = items.values();
  // The workers share one iterator, so each item is taken once.
  const work = async () => {
    for (const item of queue) await task(item);
  };
  await Promise.all(Array.from({ length: limit }, work));
}

function addUsage(a: ClaudeUsage, b: ClaudeUsage): ClaudeUsage {
  return {
    inputTokens: a.inputTokens + b.inputTokens,
    outputTokens: a.outputTokens + b.outputTokens,
    cost: addCosts(a.cost, b.cost),
  };
}

function countTokens(usages: ClaudeUsage[]): TokenCount {
  return {
    input: usages.reduce((sum, usage) => sum + usage.inputTokens, 0),
    output: usages.reduce((sum, usage) => sum + usage.outputTokens, 0),
  };
}

function addCosts(...costs: (number | null)[]): number | null {
  return costs.reduce<number | null>(
    (sum, cost) => (sum === null || cost === null ? null : sum + cost),
    0,
  );
}

function shortHash(text: string): string {
  return createHash('sha256').update(text).digest('hex').slice(0, 12);
}
