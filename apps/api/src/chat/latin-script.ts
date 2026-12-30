/**
 * Whether most letters of the text are Latin. It stops questions in Russian, Greek or Chinese before
 * any paid request. French or German pass, and the prompt declines them.
 */
export function isMostlyLatin(text: string): boolean {
  const letters = text.match(/\p{L}/gu) ?? [];
  const latin = letters.filter((letter) => /\p{Script=Latin}/u.test(letter));
  return latin.length * 2 >= letters.length;
}
