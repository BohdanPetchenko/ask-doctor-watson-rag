import { Module } from '@nestjs/common';
import { SearchModule } from '../search/search.module.js';
import { AnswersService } from './answers.service.js';
import { ClaudeClient } from './claude.client.js';

@Module({
  imports: [SearchModule],
  providers: [AnswersService, ClaudeClient],
  exports: [AnswersService],
})
export class AnswersModule {}
