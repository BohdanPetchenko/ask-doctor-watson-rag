import { Module } from '@nestjs/common';
import { CorpusModule } from '../corpus/corpus.module.js';
import { EmbeddingsModule } from '../embeddings/embeddings.module.js';
import { SearchModule } from '../search/search.module.js';
import { EvidenceRepository } from './evidence.repository.js';
import { QuestionsRepository } from './questions.repository.js';
import { QuestionsService } from './questions.service.js';
import { RetrievalEvalService } from './retrieval-eval.service.js';
import { RunsRepository } from './runs.repository.js';

@Module({
  imports: [CorpusModule, EmbeddingsModule, SearchModule],
  providers: [
    QuestionsService,
    RetrievalEvalService,
    QuestionsRepository,
    EvidenceRepository,
    RunsRepository,
  ],
})
export class EvalsModule {}
