/**
 * Text that is embedded for a chunk. The title and chapter say which case the passage belongs to:
 * the passage itself often has only "he" and "she". After changing this, run
 * `npm run embed -- --force`.
 */
export function toPassage(chunk: { title: string; label: string | null; content: string }): string {
  const heading = chunk.label ? `${chunk.title}. ${chunk.label}` : chunk.title;
  return `${heading}\n\n${chunk.content}`;
}
