import { readFile } from 'node:fs/promises';
import { Injectable } from '@nestjs/common';
import { QUESTIONS_FILE } from '../config/paths.js';
import { type Dataset, parseDataset } from './dataset.js';

@Injectable()
export class QuestionsRepository {
  async load(): Promise<Dataset> {
    return parseDataset(await readFile(QUESTIONS_FILE, 'utf8'));
  }
}
