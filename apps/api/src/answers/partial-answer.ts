/** The start of the `answer` string, up to the last complete character. */
const ANSWER_START = /^\s*\{\s*"answer"\s*:\s*"((?:[^"\\]|\\u[0-9a-fA-F]{4}|\\[^u])*)/;

/**
 * Reads the answer from JSON that is still being written. It relies on `answer` being the first
 * field: Claude keeps the order of required fields.
 */
export function readPartialAnswer(json: string): string {
  const raw = ANSWER_START.exec(json)?.[1];
  if (!raw) return '';
  const text = JSON.parse(`"${raw}"`) as string;
  // Half of a character outside the basic plane, such as an emoji. The other half comes next.
  return text.replace(/[\uD800-\uDBFF]$/, '').trimStart();
}
