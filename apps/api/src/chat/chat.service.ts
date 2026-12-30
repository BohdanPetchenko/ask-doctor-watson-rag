import { Injectable, Logger } from '@nestjs/common';
import { AnswersService, type Citation } from '../answers/answers.service.js';
import { NOT_ENGLISH_ANSWER } from '../answers/prompt.js';
import { EmbeddingsService } from '../embeddings/embeddings.service.js';
import { UserFacingError } from '../user-facing-error.js';
import type { ChatRequest } from './chat-request.js';
import { isMostlyLatin } from './latin-script.js';
import { QuestionRewriterService } from './question-rewriter.service.js';

export type ChatEvent =
  /** What was searched for, sent when it differs from what the reader wrote. */
  | { type: 'rewritten'; question: string }
  | { type: 'delta'; text: string }
  /** The final text replaces the deltas: a filtered answer is withdrawn. */
  | { type: 'done'; text: string; citations: Citation[]; rejectedCitations: number }
  | { type: 'error'; message: string };

@Injectable()
export class ChatService {
  private readonly logger = new Logger(ChatService.name);

  constructor(
    private readonly embeddings: EmbeddingsService,
    private readonly rewriter: QuestionRewriterService,
    private readonly answers: AnswersService,
  ) {}

  /** Never rejects: the response has already started, so an error is one more event. */
  async reply(
    { question, history }: ChatRequest,
    emit: (event: ChatEvent) => void,
    signal: AbortSignal,
  ): Promise<void> {
    try {
      if (!isMostlyLatin(question)) {
        emit({ type: 'done', text: NOT_ENGLISH_ANSWER, citations: [], rejectedCitations: 0 });
        return;
      }
      await this.embeddings.assertFullyEmbedded();
      const rewritten = await this.rewriter.rewrite(history, question, signal);
      if (rewritten.question !== question) {
        emit({ type: 'rewritten', question: rewritten.question });
      }
      let sent = 0;
      const { text, citations, rejectedCitations } = await this.answers.ask(rewritten.question, {
        signal,
        onText: (soFar) => {
          if (soFar.length === sent) return;
          emit({ type: 'delta', text: soFar.slice(sent) });
          sent = soFar.length;
        },
      });
      emit({ type: 'done', text, citations, rejectedCitations });
    } catch (error) {
      if (signal.aborted) {
        this.logger.log('The reader left, the answer was stopped');
        return;
      }
      this.logger.error(error);
      const message =
        error instanceof UserFacingError ? error.message : 'Something went wrong. See the API log.';
      emit({ type: 'error', message });
    }
  }
}
