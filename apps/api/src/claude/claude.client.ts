import Anthropic from '@anthropic-ai/sdk';
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod';
import { Inject, Injectable } from '@nestjs/common';
import type { z } from 'zod';
import { ENV } from '../config/config.module.js';
import type { Effort, Env } from '../config/env.js';
import { ClaudeError, toClaudeError } from './claude-error.js';
import { parseReply } from './parse-reply.js';
import { costInDollars } from './pricing.js';

export interface ClaudeRequest<T> {
  model: string;
  effort: Effort;
  /** Includes the model's thinking, which is billed as output. */
  maxTokens: number;
  system: string;
  prompt: string;
  /** The reply is JSON of this shape. */
  schema: z.ZodType<T>;
}

export interface ClaudeUsage {
  inputTokens: number;
  outputTokens: number;
  /** Null when the price of the model is not known. */
  cost: number | null;
}

@Injectable()
export class ClaudeClient {
  private sdk?: Anthropic;

  constructor(@Inject(ENV) private readonly env: Env) {}

  /** `reply` is null when Claude's safety filters stopped it. */
  async ask<T>(request: ClaudeRequest<T>): Promise<{ reply: T | null; usage: ClaudeUsage }> {
    const message = await this.createMessage({
      model: request.model,
      max_tokens: request.maxTokens,
      output_config: { effort: request.effort, format: zodOutputFormat(request.schema) },
      system: request.system,
      messages: [{ role: 'user', content: request.prompt }],
    });
    const usage = {
      inputTokens: message.usage.input_tokens,
      outputTokens: message.usage.output_tokens,
      cost: costInDollars(request.model, message.usage),
    };
    return { reply: parseReply(message, request.schema), usage };
  }

  private async createMessage(
    params: Anthropic.MessageCreateParamsNonStreaming,
  ): Promise<Anthropic.Message> {
    // Checked here and not at startup: search and its evals work without a key.
    if (!this.env.ANTHROPIC_API_KEY) {
      throw new ClaudeError('Claude needs ANTHROPIC_API_KEY in .env.');
    }
    // The SDK retries rate limits, server errors and lost connections on its own.
    this.sdk ??= new Anthropic({ apiKey: this.env.ANTHROPIC_API_KEY, timeout: 60_000 });
    try {
      return await this.sdk.messages.create(params);
    } catch (error) {
      throw toClaudeError(error);
    }
  }
}
