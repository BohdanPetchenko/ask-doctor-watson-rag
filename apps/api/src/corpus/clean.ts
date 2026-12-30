/** Removes Project Gutenberg's header and license, which surround the book itself. */
export function stripGutenberg(raw: string): string {
  const match =
    /^\*\*\* ?START OF TH(?:E|IS) PROJECT GUTENBERG EBOOK.*$([\s\S]*)^\*\*\* ?END OF TH(?:E|IS) PROJECT GUTENBERG EBOOK/m.exec(
      raw.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n'),
    );
  if (!match?.[1]) throw new Error('Project Gutenberg start or end marker not found');
  return match[1];
}

/**
 * Gives all books the same typography and drops editorial markup, keeping line breaks.
 *
 * Most files use curly quotes, one uses straight quotes and "--". Curly to straight is the only
 * direction that needs no guessing, and exact quote checks need a single form.
 */
export function normalizeMarkup(text: string): string {
  return (
    text
      .replace(/[“”]/g, '"')
      .replace(/[‘’]/g, "'")
      // A newspaper headline drawn as an ASCII box
      .replace(/^ *\+-+\+ *$/gm, '')
      .replace(/^ *\|(.*)\| *$/gm, '$1')
      .replace(/--/g, '—')
      .replace(/(?:\.・)+\.?/g, '...')
      .replace(/^\[Illustration[^\]]*\]$/gm, '')
      // Text stand-in for the map in "The Priory School"
      .replace(/^ *Holmes'-map$\s*^ *HOLMES' MAP OF THE NEIGHBOURHOOD OF THE SCHOOL\.$/m, '')
      // Footnote bodies are indented and start with the marker; then the markers themselves go.
      .replace(/^ +\[\d+\] (?:.+\n)+/gm, '')
      .replace(/\[\d+\]/g, '')
      .replace(/^ *THE END$/gm, '')
      .replace(/_/g, '')
  );
}

const SHORT_LINE = 50;

/** Undoes hard wrapping. Paragraphs end up on one line each, separated by a blank line. */
export function unwrap(text: string): string {
  return text
    .split(/\n\s*\n/)
    .map((block) => block.split('\n').map((line) => line.trim().replace(/\s+/g, ' ')))
    .map((lines) => lines.filter(Boolean))
    .filter((lines) => lines.length > 0)
    .map(joinLines)
    .join('\n\n');
}

function joinLines(lines: string[]): string {
  // Verse, addresses and lists: a wrapped paragraph never breaks this early.
  const isDeliberate = lines.slice(0, -1).every((line) => line.length < SHORT_LINE);
  if (isDeliberate) return lines.join('\n');
  // A line that ends in a dash or a hyphen continues without a space.
  return lines.reduce((joined, line) => joined + (/[—-]$/.test(joined) ? '' : ' ') + line);
}
