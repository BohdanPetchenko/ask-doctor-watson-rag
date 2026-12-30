import { expect, it } from 'vitest';
import { toPassage } from '../src/embeddings/passage.js';

it('puts the title and chapter before the text', () => {
  expect(toPassage({ title: 'T', label: 'Chapter 1: A', content: 'x' })).toBe(
    'T. Chapter 1: A\n\nx',
  );
  expect(toPassage({ title: 'T', label: null, content: 'x' })).toBe('T\n\nx');
});
