import { expect, it } from 'vitest';
import { SILENCE, speak, type Speech } from './speech';

function tell(text: string): Speech[] {
  const steps: Speech[] = [];
  for (let speech = SILENCE; speech.said < text.length;) steps.push((speech = speak(speech, text)));
  return steps;
}

it('says every character and moves the mouth with the letters', () => {
  const steps = tell('Mr. Holmes, a pipe');
  expect(steps.at(-1)?.said).toBe(18);
  expect(steps.some(({ mouth }) => mouth === 1)).toBe(true);
  expect(speak(SILENCE, 'mmm').mouth).toBe(0);
});

it('is silent after a phrase, longer after a sentence', () => {
  expect(speak(SILENCE, 'ab, cd')).toMatchObject({ said: 3, phrases: 1, pause: 2 });
  const stop = speak(SILENCE, 'ab. cd');
  expect(stop.pause).toBe(4);
  expect(speak(stop, 'ab. cd')).toMatchObject({ said: 3, pause: 3, mouth: 0 });
});

it('closes the mouth while the next words have not arrived', () => {
  expect(speak({ ...SILENCE, said: 3, mouth: 1 }, 'aaa')).toMatchObject({ said: 3, mouth: 0 });
});

it('hurries when much text is waiting, so a long answer is told within ten seconds', () => {
  const answer = 'Holmes looked at the letter and laughed aloud. '.repeat(13);
  expect(tell(answer).length * 80).toBeLessThan(10_000);
});
