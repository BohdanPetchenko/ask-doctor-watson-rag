import { Inject, Injectable } from '@nestjs/common';
import { z } from 'zod';
import { ClaudeClient, type ClaudeUsage } from '../claude/claude.client.js';
import { ENV } from '../config/config.module.js';
import type { Env } from '../config/env.js';
import type { ChatMessage } from './chat-request.js';
import { REWRITE_PROMPT, toRewriteMessage } from './rewrite-prompt.js';

const MAX_TOKENS = 2_000;

const replySchema = z.object({ question: z.string() });

@Injectable()
export class QuestionRewriterService {
  constructor(
    @Inject(ENV) private readonly env: Env,
    private readonly claude: ClaudeClient,
  ) {}

  /** Turns a follow-up into a question that search can understand. */
  async rewrite(
    history: ChatMessage[],
    question: string,
    signal?: AbortSignal,
  ): Promise<{ question: string; usage: ClaudeUsage | null }> {
    if (!history.length) return { question, usage: null };
    const { reply, usage } = await this.claude.ask(
      {
        model: this.env.REWRITE_MODEL,
        effort: this.env.REWRITE_EFFORT,
        maxTokens: MAX_TOKENS,
        system: REWRITE_PROMPT,
        prompt: toRewriteMessage(history, question),
        schema: replySchema,
      },
      { signal },
    );
    // A filtered or empty rewrite is no reason to fail: the answer prompt can still decline.
    return { question: reply?.question.trim() || question, usage };
  }
}
