import { Module } from '@nestjs/common';
import { seconds, ThrottlerModule } from '@nestjs/throttler';
import { AnswersModule } from '../answers/answers.module.js';
import { ClaudeModule } from '../claude/claude.module.js';
import { EmbeddingsModule } from '../embeddings/embeddings.module.js';
import { ChatController } from './chat.controller.js';
import { ChatService } from './chat.service.js';
import { QuestionRewriterService } from './question-rewriter.service.js';

/** More than a person asks. It stops a script or a bug from spending money without end. */
export const QUESTION_LIMIT = { limit: 20, ttl: seconds(60) };

@Module({
  imports: [
    AnswersModule,
    ClaudeModule,
    EmbeddingsModule,
    ThrottlerModule.forRoot([QUESTION_LIMIT]),
  ],
  controllers: [ChatController],
  providers: [ChatService, QuestionRewriterService],
  exports: [QuestionRewriterService],
})
export class ChatModule {}
