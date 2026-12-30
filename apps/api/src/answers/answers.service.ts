import type Anthropic from '@anthropic-ai/sdk';
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod';
import { Inject, Injectable } from '@nestjs/common';
import { z } from 'zod';
import { ENV } from '../config/config.module.js';
import type { Env } from '../config/env.js';
import type { SearchResult } from '../search/chunks.repository.js';
import { SearchService } from '../search/search.service.js';
import { ClaudeClient } from './claude.client.js';
import { costInDollars } from './pricing.js';
import { FILTERED_ANSWER, SYSTEM_PROMPT, toUserMessage } from './prompt.js';

/** Includes the model's thinking, which is billed as output. */
const MAX_TOKENS = 4_000;

const replySchema = z.object({
  answer: z.string(),
  quotes: z.array(z.object({ passage: z.int(), text: z.string() })),
});

export interface Citation {
  chunkId: number;
  title: string;
  label: string | null;
  /** Appears word for word in the chunk. */
  quote: string;
}

export interface Answer {
  text: string;
  citations: Citation[];
  /** Quotes that are not in the passage they name. They are never shown. */
  rejectedCitations: number;
  usage: { inputTokens: number; outputTokens: number; cost: number | null };
}

@Injectable()
export class AnswersService {
  constructor(
    @Inject(ENV) private readonly env: Env,
    private readonly search: SearchService,
    private readonly claude: ClaudeClient,
  ) {}

  /** The question must make sense on its own, without earlier messages. */
  async ask(question: string): Promise<Answer> {
    const passages = await this.search.search(question, this.env.ANSWER_PASSAGES);
    const message = await this.claude.createMessage({
      model: this.env.ANSWER_MODEL,
      max_tokens: MAX_TOKENS,
      output_config: { effort: this.env.ANSWER_EFFORT, format: zodOutputFormat(replySchema) },
      system: SYSTEM_PROMPT,
      messages: [{ role: 'user', content: toUserMessage(question, passages) }],
    });
    const usage = {
      inputTokens: message.usage.input_tokens,
      outputTokens: message.usage.output_tokens,
      cost: costInDollars(this.env.ANSWER_MODEL, message.usage),
    };
    // A filtered reply may stop halfway, so its text is dropped.
    if (message.stop_reason === 'refusal') {
      return { text: FILTERED_ANSWER, citations: [], rejectedCitations: 0, usage };
    }
    const { answer, quotes } = parseReply(message);
    return { text: answer, ...checkQuotes(quotes, passages), usage };
  }
}

function parseReply(message: Anthropic.Message): z.infer<typeof replySchema> {
  const json = message.content
    .filter((block) => block.type === 'text')
    .map((block) => block.text)
    .join('');
  // The format is guaranteed only for a reply that was finished.
  if (message.stop_reason !== 'end_turn' || !json) {
    throw new Error(`Claude did not finish the answer (stop reason: ${message.stop_reason})`);
  }
  const reply = replySchema.parse(JSON.parse(json));
  if (!reply.answer.trim()) throw new Error('Claude returned an empty answer');
  return { ...reply, answer: reply.answer.trim() };
}

/** The model writes the quotes itself, so nothing is shown before it is found in the passage. */
function checkQuotes(
  quotes: { passage: number; text: string }[],
  passages: SearchResult[],
): Pick<Answer, 'citations' | 'rejectedCitations'> {
  const citations = new Map<string, Citation>();
  let rejectedCitations = 0;
  for (const { passage: number, text } of quotes) {
    const passage = passages[number - 1];
    const quote = text.trim();
    if (!passage || !quote || !passage.content.includes(quote)) {
      rejectedCitations++;
      continue;
    }
    const { chunkId, title, label } = passage;
    // Neighbouring chunks overlap, so the same sentence may come from two of them.
    citations.set(`${title}\n${label}\n${quote}`, { chunkId, title, label, quote });
  }
  return { citations: [...citations.values()], rejectedCitations };
}
