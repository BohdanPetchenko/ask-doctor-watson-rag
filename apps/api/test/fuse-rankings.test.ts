import { expect, it } from 'vitest';
import { fuseRankings } from '../src/search/fuse-rankings.js';

it('prefers results found by both methods and keeps the rest', () => {
  expect(
    fuseRankings([
      [1, 2, 3],
      [4, 2],
    ]),
  ).toEqual([2, 1, 4, 3]);
  expect(fuseRankings([[], [7, 8]])).toEqual([7, 8]);
});
