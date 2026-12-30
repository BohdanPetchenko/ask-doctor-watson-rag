import { Injectable } from '@nestjs/common';
import type { Dataset, EvalQuestion } from './dataset.js';
import { EvidenceRepository } from './evidence.repository.js';
import { QuestionsRepository } from './questions.repository.js';

/** The reference questions that all evals share. */
@Injectable()
export class QuestionsService {
  constructor(
    private readonly questions: QuestionsRepository,
    private readonly evidence: EvidenceRepository,
  ) {}

  async getByIds(ids: string[]): Promise<EvalQuestion[]> {
    const { questions } = await this.questions.load();
    return ids.map((id) => {
      const found = questions.find((question) => question.id === id);
      if (!found) throw new Error(`No question "${id}" in evals/questions.json`);
      return found;
    });
  }

  /** Every quote must exist in its work and fit in a chunk; otherwise search could never find it. */
  async loadVerified(): Promise<Dataset> {
    const dataset = await this.questions.load();
    const problems: string[] = [];
    for (const { id, evidence } of dataset.questions) {
      for (const { work, quote } of evidence.flatMap((fact) => fact.anyOf)) {
        const { inText, inChunk } = await this.evidence.locate(work, quote);
        if (!inText) problems.push(`${id}: not in "${work}": ${quote}`);
        else if (!inChunk) problems.push(`${id}: split between chunks: ${quote}`);
      }
    }
    if (problems.length) throw new Error(`Invalid evidence:\n${problems.join('\n')}`);
    return dataset;
  }
}
