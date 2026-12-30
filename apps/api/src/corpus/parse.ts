import { normalizeMarkup, stripGutenberg, unwrap } from './clean.js';
import type { Book, Story } from './manifest.js';

export interface Work {
  title: string;
  kind: 'novel' | 'story';
  /** Collection the story was published in, null for novels. */
  collection: string | null;
  gutenbergId: number;
  sections: Section[];
}

/** A chapter of a novel, a numbered part of a story, or a whole story. */
export interface Section {
  /** For example "Part II, Chapter 5: The Avenging Angels". Null for an undivided story. */
  label: string | null;
  text: string;
}

/** Longest title matter allowed before the first heading. Anything longer is lost prose. */
const MAX_PREAMBLE = 400;

export function parseBook(book: Book, raw: string): Work[] {
  let text = normalizeMarkup(stripGutenberg(raw));
  if (book.endsBefore) {
    const end = text.indexOf(book.endsBefore);
    if (end < 0) throw new Error(`${book.title}: "${book.endsBefore}" not found`);
    text = text.slice(0, end);
  }
  const lines = text.split('\n');

  if (book.kind === 'novel') {
    const sections = parseChapters(lines);
    expectCount(`${book.title}: chapters`, sections.length, book.chapters);
    return [
      {
        title: book.title,
        kind: 'novel',
        collection: null,
        gutenbergId: book.gutenbergId,
        sections,
      },
    ];
  }

  return splitStories(book.title, lines, book.stories ?? []).map(({ story, body }) => ({
    title: story.title,
    kind: 'story',
    collection: book.title,
    gutenbergId: book.gutenbergId,
    sections: parseStory(story, body),
  }));
}

function parseChapters(lines: string[]): Section[] {
  const sections: Section[] = [];
  let part: string | null = null;
  let label: string | null = null;
  let body: string[] = [];

  const flush = () => {
    if (label) sections.push({ label, text: unwrap(body.join('\n')) });
    label = null;
    body = [];
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i] ?? '';
    // Entries in the table of contents never match: they are indented or carry the title.
    const partHeading = /^PART ([IVX]+)\.?$/.exec(line);
    const chapterHeading = /^chapter ([IVX]+|\d+)\.?$/i.exec(line);
    if (partHeading?.[1]) {
      flush();
      part = partHeading[1];
    } else if (chapterHeading?.[1]) {
      flush();
      while (!lines[++i]?.trim());
      const title = tidyTitle(lines[i] ?? '');
      const chapter = `Chapter ${toNumber(chapterHeading[1])}: ${title}`;
      label = part ? `Part ${part}, ${chapter}` : chapter;
    } else if (line === 'Epilogue') {
      flush();
      label = 'Epilogue';
    } else {
      // Text outside a chapter is title matter: contents, dedication, part titles.
      if (label) body.push(line);
    }
  }
  flush();
  return sections;
}

function splitStories(
  book: string,
  lines: string[],
  stories: Story[],
): { story: Story; body: string[] }[] {
  const keys = lines.map(headingKey);
  // The table of contents comes first, so the last match is the heading itself.
  const starts = stories.map((story) => keys.lastIndexOf(headingKey(story.title)));
  starts.forEach((start, i) => {
    if (start <= (starts[i - 1] ?? -1)) {
      throw new Error(`${book}: heading of "${stories[i]?.title}" not found in order`);
    }
  });
  return stories.map((story, i) => {
    const body = lines.slice((starts[i] ?? 0) + 1, starts[i + 1]);
    // The Case-Book prints the number of the next story on a line above its title.
    while (body.length && /^\s*(?:[IVX]+\.?)?\s*$/.test(body.at(-1) ?? '')) body.pop();
    return { story, body };
  });
}

function parseStory(story: Story, body: string[]): Section[] {
  const headings = body.flatMap((line, index) => {
    // "... said I." can wrap so that "I." is alone on a line, but then text comes right before it.
    if (body[index - 1]?.trim() || body[index + 1]?.trim()) return [];
    const roman = /^ ?(?:PART )?([IVX]+)\.?$/.exec(line);
    if (roman?.[1]) return [{ index, label: `Part ${toNumber(roman[1])}` }];
    const numbered = story.parts ? /^ ?(\d)\. (\S.*)$/.exec(line) : null;
    return numbered ? [{ index, label: `Part ${numbered[1]}: ${numbered[2]}` }] : [];
  });
  expectCount(`${story.title}: parts`, headings.length, story.parts ?? 0);
  if (headings.length === 0) return [{ label: null, text: unwrap(body.join('\n')) }];

  const preamble = unwrap(body.slice(0, headings[0]?.index).join('\n'));
  if (preamble.length > MAX_PREAMBLE) {
    throw new Error(`${story.title}: unexpected text before the first part`);
  }
  return headings.map(({ index, label }, i) => ({
    label,
    text: unwrap(body.slice(index + 1, headings[i + 1]?.index).join('\n')),
  }));
}

function headingKey(line: string): string {
  return line
    .trim()
    .replace(/^[IVX]+\.?\s+/, '')
    .replace(/["\s]+/g, ' ')
    .replace(/\.$/, '')
    .trim()
    .toUpperCase();
}

const MINOR_WORDS = new Set(['a', 'an', 'and', 'for', 'in', 'of', 'on', 'the', 'to', 'with']);

/** Drops the final period and converts titles set in capitals to title case. */
function tidyTitle(line: string): string {
  // Keep the period of an abbreviation such as "M.D."
  const title = line.trim().replace(/(?<!\.[A-Z])\.$/, '');
  if (title !== title.toUpperCase()) return title;
  return title
    .toLowerCase()
    .split(' ')
    .map((word, i) =>
      i > 0 && MINOR_WORDS.has(word)
        ? word
        : word.replace(/(^|\.)[a-z]/g, (letter) => letter.toUpperCase()),
    )
    .join(' ');
}

function toNumber(numeral: string): number {
  if (/^\d+$/.test(numeral)) return Number(numeral);
  const values: Record<string, number> = { I: 1, V: 5, X: 10 };
  const digits = [...numeral.toUpperCase()].map((char) => values[char] ?? 0);
  return digits.reduce((sum, n, i) => sum + (n < (digits[i + 1] ?? 0) ? -n : n), 0);
}

function expectCount(what: string, actual: number, expected: number | undefined): void {
  if (actual !== expected) throw new Error(`${what}: expected ${expected}, found ${actual}`);
}
