import { expect, it } from 'vitest';
import { findSentenceEnd, pickVoice } from './voice';

const voice = (name: string, lang: string, localService = true) =>
  ({ name, lang, localService }) as SpeechSynthesisVoice;

it('prefers a British male voice, then any British, then any English', () => {
  const milena = voice('Milena', 'ru-RU');
  const samantha = voice('Samantha', 'en-US');
  const martha = voice('Martha', 'en-GB');
  const daniel = voice('Дэниэл (английский (Великобритания))', 'en_GB');
  expect(pickVoice([milena, samantha, martha, daniel])).toBe(daniel);
  expect(pickVoice([milena, samantha, martha])).toBe(martha);
  expect(pickVoice([milena, samantha])).toBe(samantha);
  expect(pickVoice([milena])).toBeNull();

  // Another remote voice is used only when the computer has none.
  const remote = voice('Google UK English Female', 'en-GB', false);
  expect(pickVoice([remote, martha])).toBe(martha);
  expect(pickVoice([remote, samantha])).toBe(remote);
  const favourite = voice('Google UK English Male', 'en-GB', false);
  expect(pickVoice([daniel, remote, favourite])).toBe(favourite);
});

it('finds where a sentence ends', () => {
  const text = 'He met Dr. J. Mortimer. "Was it?" he asked';
  const end = findSentenceEnd(text, 0, false);
  expect(text.slice(0, end ?? 0)).toBe('He met Dr. J. Mortimer. ');
  expect(text.slice(end ?? 0, findSentenceEnd(text, end ?? 0, false) ?? 0)).toBe('"Was it?" ');
});

it('waits for the rest of a sentence until the answer is complete', () => {
  expect(findSentenceEnd('It was', 0, false)).toBeNull();
  expect(findSentenceEnd('It was he.', 0, false)).toBeNull();
  expect(findSentenceEnd('It was he.', 0, true)).toBe(10);
  expect(findSentenceEnd('It was he.', 10, true)).toBeNull();
});

it('divides a very long sentence after a comma, or between words', () => {
  const clause = 'he looked at the old letter for a while, ';
  const long = clause.repeat(6);
  const end = findSentenceEnd(long, 0, false) ?? 0;
  expect(end).toBeLessThanOrEqual(150);
  expect(long.slice(0, end)).toBe(clause.repeat(3));
  const words = 'word '.repeat(60);
  expect(findSentenceEnd(words, 0, false)).toBe(150);
  expect(findSentenceEnd('x'.repeat(400), 0, true)).toBe(150);
});
