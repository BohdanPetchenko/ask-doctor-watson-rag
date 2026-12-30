import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { SILENCE, speak, SPEECH_STEP } from './speech';
import type { Turn } from './use-chat';

/**
 * Tells the answer of the last turn. The text appears as it is said.
 * @param heard how much of the text the voice has reached; Infinity when nobody reads it aloud
 */
export function useSpeech(turn: Turn | undefined, heard: number) {
  const isMotionReduced = useReducedMotion();
  const id = turn?.id;
  const text = turn?.text ?? '';
  const [progress, setProgress] = useState({ id, speech: SILENCE });
  // A new question starts in silence, before the first step.
  const speech = progress.id === id ? progress.speech : SILENCE;
  const isInstant = isMotionReduced || turn?.status === 'failed';
  const isSpeaking = !isInstant && speech.said < text.length;

  // Deltas may arrive more often than the steps, so they must not restart the timer.
  const latest = useRef(text);
  useEffect(() => {
    latest.current = text.slice(0, heard);
  }, [text, heard]);

  useEffect(() => {
    if (!isSpeaking) return;
    const timer = setInterval(() => {
      setProgress((last) => ({
        id,
        speech: speak(last.id === id ? last.speech : SILENCE, latest.current),
      }));
    }, SPEECH_STEP);
    return () => clearInterval(timer);
  }, [id, isSpeaking]);

  const lean: -1 | 1 = speech.phrases % 2 ? -1 : 1;
  return {
    said: isInstant ? text : text.slice(0, speech.said),
    isSpeaking,
    mouth: isSpeaking ? speech.mouth : 0,
    lean: isSpeaking ? lean : (0 as const),
  };
}

const REDUCED_MOTION = '(prefers-reduced-motion: reduce)';

function useReducedMotion(): boolean {
  return useSyncExternalStore(
    (onChange) => {
      const query = window.matchMedia(REDUCED_MOTION);
      query.addEventListener('change', onChange);
      return () => query.removeEventListener('change', onChange);
    },
    () => window.matchMedia(REDUCED_MOTION).matches,
  );
}
