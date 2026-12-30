import { Module } from '@nestjs/common';
import { ClaudeModule } from '../claude/claude.module.js';
import { SearchModule } from '../search/search.module.js';
import { AnswersService } from './answers.service.js';

@Module({
  imports: [SearchModule, ClaudeModule],
  providers: [AnswersService],
  exports: [AnswersService],
})
export class AnswersModule {}
