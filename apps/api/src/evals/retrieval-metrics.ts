import type { Evidence } from './dataset.js';

export const HIT_LIMIT = 5;
/** Depth of search for MRR. A fact found below this rank counts as not found. */
export const SEARCH_DEPTH = 10;

export interface RetrievalOutcome {
  id: string;
  category: string;
  /** Rank of the first passage that states any of the facts, null if there is none. */
  rank: number | null;
  /** How many of the facts are in the first `HIT_LIMIT` passages. */
  factsFound: number;
  factsTotal: number;
}

export interface RetrievalMetrics {
  questions: number;
  hitAt5: number;
  mrr: number;
  /** Share of all facts found. Matters for questions that need several passages. */
  factRecallAt5: number;
}

export function scoreRetrieval(
  question: { id: string; category: string; evidence: Evidence[] },
  results: { title: string; content: string }[],
): RetrievalOutcome {
  const ranks = question.evidence.map(({ anyOf }) => {
    const index = results.findIndex((result) =>
      anyOf.some(({ work, quote }) => result.title === work && result.content.includes(quote)),
    );
    return index < 0 ? Infinity : index + 1;
  });
  const best = Math.min(...ranks);
  return {
    id: question.id,
    category: question.category,
    rank: Number.isFinite(best) ? best : null,
    factsFound: ranks.filter((rank) => rank <= HIT_LIMIT).length,
    factsTotal: ranks.length,
  };
}

export function summarize(outcomes: RetrievalOutcome[]): RetrievalMetrics {
  const sum = (value: (outcome: RetrievalOutcome) => number) =>
    outcomes.reduce((total, outcome) => total + value(outcome), 0);
  const ratio = (part: number, whole: number) => (whole ? part / whole : 0);
  return {
    questions: outcomes.length,
    hitAt5: ratio(
      sum((o) => (isHit(o) ? 1 : 0)),
      outcomes.length,
    ),
    mrr: ratio(
      sum((o) => (o.rank ? 1 / o.rank : 0)),
      outcomes.length,
    ),
    factRecallAt5: ratio(
      sum((o) => o.factsFound),
      sum((o) => o.factsTotal),
    ),
  };
}

export function isHit(outcome: RetrievalOutcome): boolean {
  return outcome.rank !== null && outcome.rank <= HIT_LIMIT;
}
