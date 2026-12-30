import { expect, it } from 'vitest';
import { mergePassages } from '../src/search/merge-passages.js';

const text = '0123456789abcdefghij';
const range = (chunkId: number, start: number, end: number, sectionId = 1) => ({
  chunkId,
  sectionId,
  start,
  end,
  title: 'T',
  collection: null,
  label: null,
  sectionContent: text,
});
const merge = (...ranges: ReturnType<typeof range>[]) =>
  mergePassages(ranges).map(({ chunkId, content }) => [chunkId, content]);

it('joins overlapping ranges in the place of the better match', () => {
  expect(merge(range(1, 5, 9), range(2, 15, 18), range(3, 3, 6))).toEqual([
    [1, '345678'],
    [2, 'fgh'],
  ]);
});

it('joins two passages when a later range closes the gap', () => {
  expect(merge(range(1, 0, 4), range(2, 8, 12), range(3, 3, 9))).toEqual([[1, '0123456789ab']]);
});

it('keeps separate ranges and other sections apart', () => {
  expect(merge(range(1, 0, 4), range(2, 5, 8), range(3, 0, 4, 2))).toEqual([
    [1, '0123'],
    [2, '567'],
    [3, '0123'],
  ]);
});
