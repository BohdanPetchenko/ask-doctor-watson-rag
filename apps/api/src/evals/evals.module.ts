import { Module } from '@nestjs/common';
import { AnswersModule } from '../answers/answers.module.js';
import { ChatModule } from '../chat/chat.module.js';
import { ClaudeModule } from '../claude/claude.module.js';
import { CorpusModule } from '../corpus/corpus.module.js';
import { EmbeddingsModule } from '../embeddings/embeddings.module.js';
import { SearchModule } from '../search/search.module.js';
import { AnswerEvalService } from './answer-eval.service.js';
import { EvidenceRepository } from './evidence.repository.js';
import { JudgeService } from './judge.service.js';
import { QuestionsRepository } from './questions.repository.js';
import { QuestionsService } from './questions.service.js';
import { RetrievalEvalService } from './retrieval-eval.service.js';
import { RunsRepository } from './runs.repository.js';

@Module({
  imports: [AnswersModule, ChatModule, ClaudeModule, CorpusModule, EmbeddingsModule, SearchModule],
  providers: [
    QuestionsService,
    RetrievalEvalService,
    AnswerEvalService,
    JudgeService,
    QuestionsRepository,
    EvidenceRepository,
    RunsRepository,
  ],
})
export class EvalsModule {}
