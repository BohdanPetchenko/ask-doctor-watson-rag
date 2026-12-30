import type { Verdict } from './judge.service.js';

export interface AnswerOutcome extends Verdict {
  id: string;
  category: string;
  /** What search and Claude received instead of a follow-up question. */
  rewritten?: string;
  answer: string;
  /** Quotes shown to the user. All of them are verbatim. */
  quotes: string[];
  /** Quotes that were not verbatim and were hidden. */
  rejectedQuotes: number;
  /** How many of the needed facts search gave to the model. Tells a search miss from a bad answer. */
  factsInPassages: number;
  factsTotal: number;
}

export interface AnswerMetrics {
  questions: number;
  /** Shares of all questions. Only a complete answer, or a due refusal, is correct. */
  correct: number;
  partial: number;
  /** Share of answers without a single unsupported claim. */
  grounded: number;
  /** Share of the quotes written by the model that were found in the passages. */
  verbatimQuotes: number;
}

export function isCorrect(outcome: AnswerOutcome): boolean {
  return outcome.correctness === 'correct';
}

export function summarizeAnswers(outcomes: AnswerOutcome[]): AnswerMetrics {
  const share = (passes: (outcome: AnswerOutcome) => boolean) =>
    outcomes.length ? outcomes.filter(passes).length / outcomes.length : 0;
  const shown = outcomes.reduce((sum, o) => sum + o.quotes.length, 0);
  const rejected = outcomes.reduce((sum, o) => sum + o.rejectedQuotes, 0);
  return {
    questions: outcomes.length,
    correct: share(isCorrect),
    partial: share((o) => o.correctness === 'partial'),
    grounded: share((o) => o.unsupported.length === 0),
    verbatimQuotes: shown + rejected ? shown / (shown + rejected) : 1,
  };
}
