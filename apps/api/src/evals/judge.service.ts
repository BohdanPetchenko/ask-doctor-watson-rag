import { Inject, Injectable } from '@nestjs/common';
import { z } from 'zod';
import { ClaudeClient, type ClaudeUsage } from '../claude/claude.client.js';
import { ENV } from '../config/config.module.js';
import type { Env } from '../config/env.js';
import type { SearchResult } from '../search/chunks.repository.js';
import type { EvalQuestion } from './dataset.js';
import { JUDGE_PROMPT, toJudgeMessage } from './judge-prompt.js';

/** Includes the thinking, which this model always does. */
const MAX_TOKENS = 8_000;

// The findings come before the grade, so that the grade follows from them.
const verdictSchema = z.object({
  missing: z.array(z.string()),
  unsupported: z.array(z.string()),
  reason: z.string(),
  correctness: z.enum(['correct', 'partial', 'incorrect']),
});

export type Verdict = z.infer<typeof verdictSchema>;

@Injectable()
export class JudgeService {
  constructor(
    @Inject(ENV) private readonly env: Env,
    private readonly claude: ClaudeClient,
  ) {}

  async judge(
    question: EvalQuestion,
    passages: SearchResult[],
    answer: string,
  ): Promise<{ verdict: Verdict; usage: ClaudeUsage }> {
    const { reply, usage } = await this.claude.ask({
      model: this.env.JUDGE_MODEL,
      effort: this.env.JUDGE_EFFORT,
      maxTokens: MAX_TOKENS,
      system: JUDGE_PROMPT,
      prompt: toJudgeMessage(question, passages, answer),
      schema: verdictSchema,
    });
    if (!reply) throw new Error('The safety filters stopped the judge');
    return { verdict: reply, usage };
  }
}
