/** Chosen by ear. Only Chrome has it. The text is sent to Google, and the words are not reported. */
const FAVOURITE = 'Google UK English Male';
/** British male voices of macOS and Windows, the best first. macOS translates the names. */
const PREFERRED = [/daniel|дэниэл/i, /arthur/i, /ryan|thomas/i, /george/i];

/**
 * Chooses the voice for Dr. Watson. Without a British one, any English voice will do. After the
 * favourite come the voices of the computer, which work offline and report the words.
 */
export function pickVoice(voices: SpeechSynthesisVoice[]): SpeechSynthesisVoice | null {
  const favourite = voices.find(({ name }) => name === FAVOURITE);
  if (favourite) return favourite;
  // Android writes en_GB.
  const speaks = (language: string) => {
    const all = voices.filter(({ lang }) => lang.replace('_', '-').startsWith(language));
    const local = all.filter(({ localService }) => localService);
    return local.length ? local : all;
  };
  const british = speaks('en-GB');
  for (const name of PREFERRED) {
    const voice = british.find((candidate) => name.test(candidate.name));
    if (voice) return voice;
  }
  return british[0] ?? speaks('en')[0] ?? null;
}

/** A full stop, unless it belongs to a title or an initial, with the closing quotes and the space. */
const SENTENCE_END = /(?<!\b(?:Mr|Mrs|Ms|Dr|St|Prof|Col|Capt|[A-Z]))[.!?]["'”’)]*\s+/g;

/**
 * Where the sentence that starts at `from` ends, or null while the rest of it has not arrived. The
 * voice reads by sentences, so it can begin before the answer is complete.
 */
export function findSentenceEnd(text: string, from: number, isComplete: boolean): number | null {
  SENTENCE_END.lastIndex = from;
  if (SENTENCE_END.test(text)) return SENTENCE_END.lastIndex;
  return isComplete && from < text.length ? text.length : null;
}
