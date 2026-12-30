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

export interface ClaudeRequestOptions {
  /** Called with the whole text of the reply so far, which is JSON that is not finished yet. */
  onText?: (json: string) => void;
  /** Stops the request, and with it the billing of further output. */
  signal?: AbortSignal;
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
  async ask<T>(
    request: ClaudeRequest<T>,
    options: ClaudeRequestOptions = {},
  ): Promise<{ reply: T | null; usage: ClaudeUsage }> {
    // Only the schema is passed on. With its `parse` function the SDK would parse a streamed reply
    // itself and fail on a filtered one, which may end halfway.
    const { type, schema } = zodOutputFormat(request.schema);
    const message = await this.createMessage(
      {
        model: request.model,
        max_tokens: request.maxTokens,
        output_config: { effort: request.effort, format: { type, schema } },
        system: request.system,
        messages: [{ role: 'user', content: request.prompt }],
      },
      options,
    );
    const usage = {
      inputTokens: message.usage.input_tokens,
      outputTokens: message.usage.output_tokens,
      cost: costInDollars(request.model, message.usage),
    };
    return { reply: parseReply(message, request.schema), usage };
  }

  private async createMessage(
    params: Anthropic.MessageCreateParamsNonStreaming,
    { onText, signal }: ClaudeRequestOptions,
  ): Promise<Anthropic.Message> {
    // Checked here and not at startup: search and its evals work without a key.
    if (!this.env.ANTHROPIC_API_KEY) {
      throw new ClaudeError('Claude needs ANTHROPIC_API_KEY in .env.');
    }
    // The SDK retries rate limits, server errors and lost connections on its own.
    this.sdk ??= new Anthropic({ apiKey: this.env.ANTHROPIC_API_KEY, timeout: 60_000 });
    try {
      if (!onText) return await this.sdk.messages.create(params, { signal });
      return await this.sdk.messages
        .stream(params, { signal })
        .on('text', (_delta, soFar) => onText(soFar))
        .finalMessage();
    } catch (error) {
      throw toClaudeError(error);
    }
  }
}
