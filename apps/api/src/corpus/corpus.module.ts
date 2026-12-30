import { Module } from '@nestjs/common';
import { BooksRepository } from './books.repository.js';
import { CorpusRepository } from './corpus.repository.js';
import { CorpusService } from './corpus.service.js';

@Module({
  providers: [CorpusService, CorpusRepository, BooksRepository],
  exports: [CorpusService],
})
export class CorpusModule {}
