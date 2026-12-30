import { Inject, Injectable } from '@nestjs/common';
import { z } from 'zod';
import { ClaudeClient, type ClaudeUsage } from '../claude/claude.client.js';
import { ENV } from '../config/config.module.js';
import type { Env } from '../config/env.js';
import type { SearchResult } from '../search/chunks.repository.js';
import { SearchService } from '../search/search.service.js';
import { readPartialAnswer } from './partial-answer.js';
import { FILTERED_ANSWER, SYSTEM_PROMPT, toUserMessage } from './prompt.js';

const MAX_TOKENS = 4_000;

// The answer comes first, so that it can be shown while the quotes are still being written.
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
  /** Everything Claude was given. The evals check the answer against it. */
  passages: SearchResult[];
  usage: ClaudeUsage;
}

export interface AskOptions {
  /** Called with the answer so far. Its quotes are not checked yet. */
  onText?: (text: string) => void;
  signal?: AbortSignal;
}

@Injectable()
export class AnswersService {
  constructor(
    @Inject(ENV) private readonly env: Env,
    private readonly search: SearchService,
    private readonly claude: ClaudeClient,
  ) {}

  /** The question must make sense on its own, without earlier messages. */
  async ask(question: string, { onText, signal }: AskOptions = {}): Promise<Answer> {
    const passages = await this.search.searchWithContext(
      question,
      this.env.ANSWER_PASSAGES,
      this.env.ANSWER_NEIGHBOURS,
    );
    // Search cannot be stopped halfway, but nothing more is paid for after it.
    signal?.throwIfAborted();
    const { reply, usage } = await this.claude.ask(
      {
        model: this.env.ANSWER_MODEL,
        effort: this.env.ANSWER_EFFORT,
        maxTokens: MAX_TOKENS,
        system: SYSTEM_PROMPT,
        prompt: toUserMessage(question, passages),
        schema: replySchema,
      },
      { onText: onText && ((json) => onText(readPartialAnswer(json))), signal },
    );
    if (!reply) {
      return { text: FILTERED_ANSWER, citations: [], rejectedCitations: 0, passages, usage };
    }
    const text = reply.answer.trim();
    if (!text) throw new Error('Claude returned an empty answer');
    return { text, ...checkQuotes(reply.quotes, passages), passages, usage };
  }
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
