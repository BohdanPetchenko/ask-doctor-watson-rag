import { useCallback, useEffect, useRef, useState } from 'react';
import { SPEECH_STEP } from './speech';
import type { Turn } from './use-chat';
import { findSentenceEnd, pickVoice } from './voice';

/** Said when the voice is switched on. Safari also needs it: the first words must follow a click. */
const GREETING = 'At your service.';
/** A voice that has not begun by then will not begin at all. */
const START_TIMEOUT = 4_000;
/** Voices from a server do not report the words. Then the place is worked out from the time. */
const WORD_TIMEOUT = 700;
/** Characters that such a voice says in a millisecond. */
const PACE = 0.015;

/** Reads the last answer aloud. `heard` is how much of its text the voice has reached. */
export function useVoice(turn: Turn | undefined) {
  const [isOn, setIsOn] = useState(false);
  /** The turn that is only shown: the voice was switched on halfway or did not work. */
  const [silentId, setSilentId] = useState<number>();
  const [progress, setProgress] = useState<{ id?: number; heard: number }>({ heard: 0 });
  /** Text up to here has been given to the voice. */
  const queued = useRef<{ id?: number; end: number }>({ end: 0 });
  const id = turn?.id;
  const text = turn?.text ?? '';
  const isComplete = turn?.status === 'done';
  const isRead = isOn && id !== undefined && id !== silentId && turn?.status !== 'failed';

  // Browsers load the list of voices when it is first asked for, so it is ready by the first click.
  useEffect(() => {
    if ('speechSynthesis' in window) window.speechSynthesis.getVoices();
  }, []);

  // Stops the voice when the turn changes, fails or is not to be read any more.
  useEffect(() => {
    if (!isRead) return;
    return () => window.speechSynthesis.cancel();
  }, [id, isRead]);

  useEffect(() => {
    if (!isRead) return;
    if (queued.current.id !== id) queued.current = { id, end: 0 };
    const isCurrent = () => queued.current.id === id;
    const reach = (heard: number) => {
      if (!isCurrent()) return;
      setProgress((last) => ({ id, heard: last.id === id ? Math.max(last.heard, heard) : heard }));
    };
    const giveUp = () => {
      if (isCurrent()) setSilentId(id);
    };
    for (;;) {
      const start = queued.current.end;
      const end = findSentenceEnd(text, start, isComplete);
      if (end === null) return;
      queued.current.end = end;
      say(text.slice(start, end), {
        isFirst: start === 0,
        onReach: (length) => reach(start + length),
        onFail: giveUp,
      });
    }
  }, [id, text, isComplete, isRead]);

  const toggle = useCallback(
    (next: boolean) => {
      window.speechSynthesis.cancel();
      setIsOn(next);
      if (!next) return;
      // An answer that is already on the screen is not taken back to be read.
      if (text) setSilentId(id);
      say(GREETING);
    },
    [id, text],
  );

  let heard = Infinity;
  if (isRead) heard = progress.id === id ? progress.heard : 0;
  return { isSupported: 'speechSynthesis' in window, isOn, toggle, heard };
}

interface SayOptions {
  /** Only the first sentence has nothing to wait for, so its silence means a broken voice. */
  isFirst: boolean;
  /** Called with the number of characters the voice has reached. */
  onReach: (length: number) => void;
  onFail: () => void;
}

/** The browser may forget an utterance that nobody holds, and its events with it. */
const speaking = new Set<SpeechSynthesisUtterance>();

function say(text: string, options?: SayOptions): void {
  const utterance = new SpeechSynthesisUtterance(text);
  const voice = pickVoice(window.speechSynthesis.getVoices());
  if (voice) utterance.voice = voice;
  utterance.lang = voice?.lang ?? 'en-GB';

  let hasStarted = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let stall: ReturnType<typeof setTimeout> | undefined;
  const finish = () => {
    clearTimeout(timer);
    clearTimeout(stall);
    speaking.delete(utterance);
  };
  if (options?.isFirst) timer = setTimeout(() => options.onFail(), START_TIMEOUT);
  utterance.onstart = () => {
    hasStarted = true;
    clearTimeout(timer);
    if (!options) return;
    const startedAt = performance.now();
    const guess = () => {
      const length = Math.min(text.length, Math.floor((performance.now() - startedAt) * PACE));
      options.onReach(length);
      if (length < text.length) timer = setTimeout(guess, SPEECH_STEP);
    };
    timer = setTimeout(guess, WORD_TIMEOUT);
    // A voice from a server may fall silent halfway without a word about it.
    stall = setTimeout(() => options.onFail(), (text.length / PACE) * 2 + START_TIMEOUT);
  };
  utterance.onboundary = ({ name, charIndex, charLength }) => {
    if (name === 'sentence') return;
    clearTimeout(timer);
    // Safari leaves out the length of the word.
    const word = charLength || (/^\S*/.exec(text.slice(charIndex))?.[0].length ?? 0);
    options?.onReach(charIndex + word);
  };
  utterance.onend = () => {
    finish();
    // Without a sound card the end comes at once, with no start before it.
    if (hasStarted) options?.onReach(text.length);
    else options?.onFail();
  };
  utterance.onerror = ({ error }) => {
    finish();
    // These two come from `cancel`, so the voice itself is fine.
    if (error !== 'canceled' && error !== 'interrupted') options?.onFail();
  };
  speaking.add(utterance);
  window.speechSynthesis.speak(utterance);
}
