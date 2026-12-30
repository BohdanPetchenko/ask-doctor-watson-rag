/** Time between two steps of the speech, in milliseconds. */
export const SPEECH_STEP = 80;

/** How far Dr. Watson has got in telling an answer. */
export interface Speech {
  /** Number of characters that have been said. */
  said: number;
  /** Phrases that are finished. */
  phrases: number;
  /** Steps to stay silent after a phrase. */
  pause: number;
  /** How wide the mouth is open, from 0 to 1. */
  mouth: number;
}

export const SILENCE: Speech = { said: 0, phrases: 0, pause: 0, mouth: 0 };

/** Characters in a step at a calm pace. */
const CALM_PACE = 3;
/** Every so many waiting characters add one more to a step. */
const HURRY = 30;

/**
 * The answer arrives in bursts, but it is told at an even pace, a little faster while much of it is
 * waiting. The mouth follows the letters, and the full stops and commas are short pauses.
 */
export function speak(speech: Speech, text: string): Speech {
  if (speech.pause > 0) return { ...speech, pause: speech.pause - 1, mouth: 0 };
  const waiting = text.length - speech.said;
  if (waiting <= 0) return { ...speech, mouth: 0 };

  const said = speech.said + Math.min(waiting, CALM_PACE + Math.floor(waiting / HURRY));
  const part = text.slice(speech.said, said);
  const isStop = /[.!?]/.test(part);
  const isPhraseEnd = isStop || /[,;:]/.test(part);
  return {
    said,
    phrases: speech.phrases + (isPhraseEnd ? 1 : 0),
    pause: isStop ? 4 : isPhraseEnd ? 2 : 0,
    mouth: mouthFor(part),
  };
}

function mouthFor(part: string): number {
  if (/[ao]/i.test(part)) return 1;
  if (/[eiuy]/i.test(part)) return 0.55;
  return /[mbp]|^\W*$/i.test(part) ? 0 : 0.25;
}
