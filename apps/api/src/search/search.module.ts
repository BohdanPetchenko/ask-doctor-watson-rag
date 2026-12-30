import { Module } from '@nestjs/common';
import { EmbeddingsModule } from '../embeddings/embeddings.module.js';
import { VoyageModule } from '../voyage/voyage.module.js';
import { ChunksRepository } from './chunks.repository.js';
import { RerankerClient } from './reranker.client.js';
import { SearchService } from './search.service.js';

@Module({
  imports: [EmbeddingsModule, VoyageModule],
  providers: [SearchService, ChunksRepository, RerankerClient],
  exports: [SearchService],
})
export class SearchModule {}
