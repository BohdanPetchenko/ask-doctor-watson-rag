import Anthropic from '@anthropic-ai/sdk';
import { Inject, Injectable } from '@nestjs/common';
import { ENV } from '../config/config.module.js';
import type { Env } from '../config/env.js';
import { ClaudeError, toClaudeError } from './claude-error.js';

@Injectable()
export class ClaudeClient {
  private sdk?: Anthropic;

  constructor(@Inject(ENV) private readonly env: Env) {}

  async createMessage(
    params: Anthropic.MessageCreateParamsNonStreaming,
  ): Promise<Anthropic.Message> {
    // Checked here and not at startup: search and its evals work without a key.
    if (!this.env.ANTHROPIC_API_KEY) {
      throw new ClaudeError('Answers need ANTHROPIC_API_KEY in .env.');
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
