import { describe, expect, it } from 'vitest';
import { chunkText, countWords } from '../src/corpus/chunk.js';
import { normalizeMarkup, stripGutenberg, unwrap } from '../src/corpus/clean.js';
import { BOOKS } from '../src/corpus/manifest.js';
import { parseBook } from '../src/corpus/parse.js';

const wrap = (body: string) =>
  `Header\r\n*** START OF THE PROJECT GUTENBERG EBOOK X ***\n${body}\n*** END OF THE PROJECT GUTENBERG EBOOK X ***\nLicense`;

describe('manifest', () => {
  it('lists the complete canon', () => {
    expect(BOOKS.filter((book) => book.kind === 'novel')).toHaveLength(4);
    expect(BOOKS.flatMap((book) => book.stories ?? [])).toHaveLength(56);
  });
});

describe('cleaning', () => {
  it('keeps only the text between the Gutenberg markers', () => {
    expect(stripGutenberg(wrap('Body')).trim()).toBe('Body');
    expect(() => stripGutenberg('no markers')).toThrow('marker not found');
  });

  it('unifies typography and removes illustrations, footnotes and italics', () => {
    const source =
      '“It’s _he_”--so,[1] yes\n\n    [1] A note\n    on two lines.\n\n[Illustration: A\nman]\n\nEnd';
    expect(unwrap(normalizeMarkup(source))).toBe('"It\'s he"—so, yes\n\nEnd');
  });

  it('joins wrapped lines but keeps deliberate line breaks', () => {
    const long = 'a line that is clearly long enough to have been wrapped by hand';
    expect(unwrap(`${long}\nand goes on—\nhere`)).toBe(`${long} and goes on—here`);
    expect(unwrap('Yours faithfully,\nTobias Gregson')).toBe('Yours faithfully,\nTobias Gregson');
  });
});

describe('parseBook', () => {
  it('labels chapters that restart in every part and ignores the contents', () => {
    const raw = wrap(
      ' PART I.\n CHAPTER I. ONE.\n\nPART I.\n\nCHAPTER I.\nTHE MAN IN GREY, M.D.\n\nFirst.\n\nPART II.\nTitle\n\nCHAPTER I.\nOn the Moor.\n\nSecond.\n\nEpilogue\n\nLast.',
    );
    const [novel] = parseBook({ gutenbergId: 1, title: 'N', kind: 'novel', chapters: 3 }, raw);
    expect(novel?.sections).toEqual([
      { label: 'Part I, Chapter 1: The Man in Grey, M.D.', text: 'First.' },
      { label: 'Part II, Chapter 1: On the Moor', text: 'Second.' },
      { label: 'Epilogue', text: 'Last.' },
    ]);
  });

  it('splits a collection and its story parts, but not a wrapped "said I."', () => {
    const raw = wrap(
      'Contents\n I. First\n II. Second\n\nI. FIRST\n\nI.\n\nOne.\n\nII.\n\nTwo.\n\nII\n\nSECOND\n\n"No," said\nI.\n\nThree.',
    );
    const stories = [{ title: 'First', parts: 2 }, { title: 'Second' }];
    const works = parseBook({ gutenbergId: 1, title: 'C', kind: 'collection', stories }, raw);
    expect(works.map((work) => work.sections)).toEqual([
      [
        { label: 'Part 1', text: 'One.' },
        { label: 'Part 2', text: 'Two.' },
      ],
      [{ label: null, text: '"No," said\nI.\n\nThree.' }],
    ]);
  });

  it('fails when the file does not match the manifest', () => {
    const book = { gutenbergId: 1, title: 'N', kind: 'novel' as const, chapters: 2 };
    expect(() => parseBook(book, wrap('Chapter 1.\nTitle\n\nText'))).toThrow('expected 2, found 1');
  });
});

describe('chunkText', () => {
  const config = { maxWords: 20, overlapWords: 5, minWords: 4 };
  const paragraph = (id: string, words: number) =>
    Array.from({ length: words }, (_, i) => `${id}${i}`).join(' ');

  it('packs whole paragraphs and repeats short ones as overlap', () => {
    const [a, b, c] = [paragraph('a', 12), paragraph('b', 5), paragraph('c', 10)];
    const contents = chunkText([a, b, c].join('\n\n'), config).map((chunk) => chunk.content);
    expect(contents).toEqual([`${a}\n\n${b}`, `${b}\n\n${c}`]);
  });

  it('splits an oversized paragraph between sentences, not after "Mr."', () => {
    const text = `${'Then came Mr. Holmes again and he sat down. '.repeat(6)}`.trim();
    const chunks = chunkText(text, config);
    expect(chunks.length).toBeGreaterThan(1);
    for (const chunk of chunks) {
      expect(chunk.content).toMatch(/^Then .*down\.$/);
      expect(chunk.wordCount).toBeLessThanOrEqual(config.maxWords);
    }
  });

  it('covers the whole text with exact offsets and no tiny tail', () => {
    const text = [14, 3, 9, 18, 2, 6, 15, 3].map((n, i) => paragraph(`p${i}_`, n)).join('\n\n');
    const chunks = chunkText(text, config);
    let covered = 0;
    for (const chunk of chunks) {
      expect(text.slice(chunk.start, chunk.end)).toBe(chunk.content);
      expect(text.slice(covered, chunk.start).trim()).toBe('');
      expect(chunk.end).toBeGreaterThan(covered);
      covered = chunk.end;
    }
    expect(covered).toBe(text.length);
    expect(countWords(chunks.at(-1)?.content ?? '')).toBeGreaterThanOrEqual(config.minWords);
  });
});
