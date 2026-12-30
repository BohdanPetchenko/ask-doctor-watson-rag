import { Module } from '@nestjs/common';
import { ENV } from '../config/config.module.js';
import { VoyageClient } from '../voyage/voyage.client.js';
import { VoyageModule } from '../voyage/voyage.module.js';
import { createEmbeddingProvider, EMBEDDING_PROVIDER } from './embedding-provider.js';
import { EmbeddingsRepository } from './embeddings.repository.js';
import { EmbeddingsService } from './embeddings.service.js';

@Module({
  imports: [VoyageModule],
  providers: [
    EmbeddingsService,
    EmbeddingsRepository,
    {
      provide: EMBEDDING_PROVIDER,
      inject: [ENV, VoyageClient],
      useFactory: createEmbeddingProvider,
    },
  ],
  exports: [EmbeddingsService],
})
export class EmbeddingsModule {}
