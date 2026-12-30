/** Usual constant from the original paper. It keeps a single first place from deciding alone. */
const RRF_K = 60;

/**
 * Reciprocal rank fusion. Merges rankings by position, because cosine similarity and BM25 scores
 * are on different scales and cannot be added up.
 */
export function fuseRankings(rankings: number[][]): number[] {
  const scores = new Map<number, number>();
  for (const ranking of rankings) {
    ranking.forEach((id, index) => {
      scores.set(id, (scores.get(id) ?? 0) + 1 / (RRF_K + index + 1));
    });
  }
  return [...scores].sort(([a, x], [b, y]) => y - x || a - b).map(([id]) => id);
}
