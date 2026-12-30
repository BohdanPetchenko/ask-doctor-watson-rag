import { useCallback, useEffect, useRef, useState } from 'react';
import { SPEECH_STEP } from './speech';
import type { Turn } from './use-chat';
import { findSentenceEnd, pickVoice } from './voice';

/** Said when the voice is switched on. Safari also needs it: the first words must follow a click. */
const GREETING = 'At your service.';
/** A sentence that has not begun by then will not begin at all. */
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
  const [progress, setProgress] = useState<Progress>({ heard: 0 });
  /** The voice at work and the text it has been given. */
  const current = useRef<{ reader: Reader; given: string } | null>(null);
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
    return () => {
      current.current?.reader.stop();
      current.current = null;
    };
  }, [id, isRead]);

  useEffect(() => {
    if (!isRead) return;
    // The final text may replace the streamed one, for example when the answer is withdrawn. It has
    // no space at the end.
    if (current.current && !text.startsWith(current.current.given.trimEnd())) {
      current.current.reader.stop();
      current.current = null;
    }
    current.current ??= {
      given: '',
      reader: createReader({
        onReach: (reader, heard) =>
          setProgress((last) =>
            last.reader === reader && last.heard >= heard ? last : { id, reader, heard },
          ),
        onFail: () => setSilentId(id),
      }),
    };
    const { reader, given } = current.current;
    let start = given.length;
    for (;;) {
      const end = findSentenceEnd(text, start, isComplete);
      if (end === null) return;
      reader.add(text.slice(start, end), start);
      current.current.given = text.slice(0, end);
      start = end;
    }
  }, [id, text, isComplete, isRead]);

  const toggle = useCallback(
    (next: boolean) => {
      window.speechSynthesis.cancel();
      setIsOn(next);
      if (!next) return;
      // An answer that is already on the screen is not taken back to be read.
      if (text) setSilentId(id);
      window.speechSynthesis.speak(createUtterance(GREETING));
    },
    [id, text],
  );

  let heard = Infinity;
  if (isRead) heard = progress.id === id ? progress.heard : 0;
  return { isSupported: 'speechSynthesis' in window, isOn, toggle, heard };
}

interface Progress {
  id?: number;
  reader?: Reader;
  heard: number;
}

interface Reader {
  /** Puts a sentence in the queue. `start` is its place in the answer. */
  add: (sentence: string, start: number) => void;
  /** After it the reader reports nothing more. */
  stop: () => void;
}

interface ReaderEvents {
  /** Called with the number of characters of the answer that the voice has reached. */
  onReach: (reader: Reader, heard: number) => void;
  /** Called when the voice has failed or fallen silent. */
  onFail: () => void;
}

/** Reads one answer, sentence by sentence. */
function createReader({ onReach, onFail }: ReaderEvents): Reader {
  // The browser may forget an utterance that nobody holds, and its events with it.
  const waiting = new Set<SpeechSynthesisUtterance>();
  let isStopped = false;
  let guessTimer: ReturnType<typeof setTimeout> | undefined;
  let silenceTimer: ReturnType<typeof setTimeout> | undefined;

  const stop = () => {
    isStopped = true;
    clearTimeout(guessTimer);
    clearTimeout(silenceTimer);
    waiting.clear();
    window.speechSynthesis.cancel();
  };
  const fail = () => {
    stop();
    onFail();
  };
  /** A voice may fall silent without a word about it, between two sentences or inside one. */
  const expectNews = (within: number) => {
    clearTimeout(silenceTimer);
    silenceTimer = setTimeout(fail, within);
  };

  const add = (sentence: string, start: number) => {
    const utterance = createUtterance(sentence);
    let hasStarted = false;
    const reach = (length: number) => onReach(reader, start + length);
    const expectRest = (said: number) =>
      expectNews(((sentence.length - said) / PACE) * 1.3 + START_TIMEOUT / 2);

    utterance.onstart = () => {
      if (isStopped) return;
      hasStarted = true;
      expectRest(0);
      const startedAt = performance.now();
      const guess = () => {
        const passed = Math.floor((performance.now() - startedAt) * PACE);
        reach(Math.min(sentence.length, passed));
        if (passed < sentence.length) guessTimer = setTimeout(guess, SPEECH_STEP);
      };
      guessTimer = setTimeout(guess, WORD_TIMEOUT);
    };
    utterance.onboundary = ({ name, charIndex, charLength }) => {
      if (isStopped || name === 'sentence') return;
      clearTimeout(guessTimer);
      expectRest(charIndex);
      // Safari leaves out the length of the word.
      const word = charLength || (/^\S*/.exec(sentence.slice(charIndex))?.[0].length ?? 0);
      reach(charIndex + word);
    };
    utterance.onend = () => {
      if (isStopped) return;
      // Without a sound card the end comes at once, with no start before it.
      if (!hasStarted) return fail();
      clearTimeout(guessTimer);
      clearTimeout(silenceTimer);
      waiting.delete(utterance);
      reach(sentence.length);
      if (waiting.size) expectNews(START_TIMEOUT);
    };
    utterance.onerror = () => {
      if (!isStopped) fail();
    };

    if (!waiting.size) expectNews(START_TIMEOUT);
    waiting.add(utterance);
    window.speechSynthesis.speak(utterance);
  };

  const reader = { add, stop };
  return reader;
}

function createUtterance(text: string): SpeechSynthesisUtterance {
  const utterance = new SpeechSynthesisUtterance(text);
  const voice = pickVoice(window.speechSynthesis.getVoices());
  if (voice) utterance.voice = voice;
  utterance.lang = voice?.lang ?? 'en-GB';
  return utterance;
}
