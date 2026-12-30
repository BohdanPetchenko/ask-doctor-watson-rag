import { Module } from '@nestjs/common';
import { VoyageClient } from './voyage.client.js';

@Module({ providers: [VoyageClient], exports: [VoyageClient] })
export class VoyageModule {}
