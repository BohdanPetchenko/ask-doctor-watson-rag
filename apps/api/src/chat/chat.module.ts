import { Module } from '@nestjs/common';
import { AnswersModule } from '../answers/answers.module.js';
import { ClaudeModule } from '../claude/claude.module.js';
import { EmbeddingsModule } from '../embeddings/embeddings.module.js';
import { ChatController } from './chat.controller.js';
import { ChatService } from './chat.service.js';
import { QuestionRewriterService } from './question-rewriter.service.js';

@Module({
  imports: [AnswersModule, ClaudeModule, EmbeddingsModule],
  controllers: [ChatController],
  providers: [ChatService, QuestionRewriterService],
  exports: [QuestionRewriterService],
})
export class ChatModule {}
