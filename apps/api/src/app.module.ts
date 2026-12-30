import { Module } from '@nestjs/common';
import { AnswersModule } from './answers/answers.module.js';
import { ChatModule } from './chat/chat.module.js';
import { ConfigModule } from './config/config.module.js';
import { CorpusModule } from './corpus/corpus.module.js';
import { DatabaseModule } from './database/database.module.js';
import { EvalsModule } from './evals/evals.module.js';
import { HealthModule } from './health/health.module.js';

@Module({
  imports: [
    ConfigModule,
    DatabaseModule,
    HealthModule,
    CorpusModule,
    AnswersModule,
    ChatModule,
    EvalsModule,
  ],
})
export class AppModule {}
