export interface ChunkingConfig {
  /** Size limit. Only the last chunk of a section may exceed it, by less than `minWords`. */
  maxWords: number;
  /** Whole paragraphs repeated from the previous chunk may add up to this many words. */
  overlapWords: number;
  /** A shorter remainder at the end of a section joins the previous chunk. */
  minWords: number;
}

/**
 * Sized in words, not tokens, so that chunks do not depend on the embedding model and both models
 * can be compared on the same chunks. The longest chunk is about 400 tokens; bge-small accepts 512.
 */
export const DEFAULT_CHUNKING: ChunkingConfig = { maxWords: 220, overlapWords: 40, minWords: 50 };

export interface Chunk {
  /** Offsets into the section text: `content === text.slice(start, end)`. */
  start: number;
  end: number;
  content: string;
  wordCount: number;
}

interface Unit {
  start: number;
  end: number;
  words: number;
}

/** Packs whole paragraphs into chunks. Only paragraphs above the limit are split, by sentence. */
export function chunkText(text: string, config: ChunkingConfig = DEFAULT_CHUNKING): Chunk[] {
  const units = splitUnits(text, config.maxWords);
  const size = (from: number, to: number) =>
    units.slice(from, to).reduce((sum, unit) => sum + unit.words, 0);

  const ranges: { from: number; to: number }[] = [];
  let covered = 0;
  while (covered < units.length) {
    const next = units[covered]?.words ?? 0;
    const previous = ranges.at(-1);

    let from = covered;
    while (
      previous &&
      from - 1 > previous.from &&
      size(from - 1, covered) <= config.overlapWords &&
      size(from - 1, covered) + next <= config.maxWords
    ) {
      from--;
    }

    let to = covered + 1;
    while (to < units.length && size(from, to + 1) <= config.maxWords) to++;

    if (previous && to === units.length && size(covered, to) < config.minWords) {
      previous.to = to;
    } else {
      ranges.push({ from, to });
    }
    covered = to;
  }

  return ranges.map(({ from, to }) => {
    const start = units[from]?.start ?? 0;
    const end = units[to - 1]?.end ?? 0;
    const content = text.slice(start, end);
    return { start, end, content, wordCount: countWords(content) };
  });
}

function splitUnits(text: string, maxWords: number): Unit[] {
  const units: Unit[] = [];
  for (const match of text.matchAll(/[^\n](?:.|\n(?!\n))*/g)) {
    const paragraph = match[0];
    const words = countWords(paragraph);
    if (words <= maxWords) {
      units.push({ start: match.index, end: match.index + paragraph.length, words });
    } else {
      units.push(...splitSentences(paragraph, match.index));
    }
  }
  return units;
}

const segmenter = new Intl.Segmenter('en', { granularity: 'sentence' });
const ENDS_WITH_ABBREVIATION = /\b(?:Mr|Mrs|Dr|St|Prof|Col|Capt|Rev|Hon|Esq|No|[A-Z])\.\s*$/;

function splitSentences(paragraph: string, offset: number): Unit[] {
  const sentences: string[] = [];
  for (const { segment } of segmenter.segment(paragraph)) {
    const last = sentences.at(-1);
    if (last !== undefined && ENDS_WITH_ABBREVIATION.test(last)) {
      sentences[sentences.length - 1] = last + segment;
    } else {
      sentences.push(segment);
    }
  }
  let position = offset;
  return sentences.map((sentence) => {
    const start = position;
    position += sentence.length;
    return { start, end: start + sentence.trimEnd().length, words: countWords(sentence) };
  });
}

export function countWords(text: string): number {
  return text.match(/\S+/g)?.length ?? 0;
}
