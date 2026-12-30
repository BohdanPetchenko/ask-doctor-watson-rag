import { useCallback, useEffect, useRef, useState } from 'react';
import { ChatError, type ChatMessage, type Citation, streamReply } from './chat-api';

/** The API accepts no more: three questions with their answers. */
const MAX_HISTORY = 6;

/** A question with its answer. */
export interface Turn {
  id: number;
  question: string;
  status: 'waiting' | 'writing' | 'done' | 'failed';
  /** The follow-up as it was understood. */
  rewritten: string | null;
  text: string;
  citations: Citation[];
  rejectedCitations: number;
  error: string | null;
}

const startTurn = (id: number, question: string): Turn => ({
  id,
  question,
  status: 'waiting',
  rewritten: null,
  text: '',
  citations: [],
  rejectedCitations: 0,
  error: null,
});

/** The conversation lives only here, so a reload of the page starts a new one. */
export function useChat() {
  const [turns, setTurns] = useState<Turn[]>([]);
  const request = useRef<AbortController | null>(null);
  const nextId = useRef(0);

  useEffect(() => () => request.current?.abort(), []);

  const run = useCallback(async (earlier: Turn[], question: string) => {
    const controller = new AbortController();
    request.current = controller;
    const id = nextId.current++;
    setTurns([...earlier, startTurn(id, question)]);
    const update = (change: (turn: Turn) => Partial<Turn>) =>
      setTurns((all) => all.map((turn) => (turn.id === id ? { ...turn, ...change(turn) } : turn)));

    try {
      for await (const event of streamReply(question, toHistory(earlier), controller.signal)) {
        if (controller.signal.aborted) return;
        if (event.type === 'error') throw new ChatError(event.message);
        if (event.type === 'rewritten') update(() => ({ rewritten: event.question }));
        if (event.type === 'delta') {
          update((turn) => ({ status: 'writing', text: turn.text + event.text }));
        }
        if (event.type === 'done') {
          const { text, citations, rejectedCitations } = event;
          update(() => ({ status: 'done', text, citations, rejectedCitations }));
          return;
        }
      }
      throw new ChatError('The answer was cut off.');
    } catch (error) {
      if (controller.signal.aborted) return;
      const message = error instanceof ChatError ? error.message : 'The connection was lost.';
      update(() => ({ status: 'failed', error: message }));
    }
  }, []);

  const last = turns.at(-1);
  const isBusy = last?.status === 'waiting' || last?.status === 'writing';

  return {
    turns,
    isBusy,
    ask: (question: string) => {
      if (!isBusy) void run(turns, question);
    },
    /** Asks the last question again in place of the failed attempt. */
    retry: () => {
      if (last?.status === 'failed') void run(turns.slice(0, -1), last.question);
    },
    reset: () => {
      request.current?.abort();
      setTurns([]);
    },
  };
}

function toHistory(turns: Turn[]): ChatMessage[] {
  return turns
    .filter((turn) => turn.status === 'done')
    .flatMap(({ question, text }): ChatMessage[] => [
      { role: 'user', content: question },
      { role: 'assistant', content: text },
    ])
    .slice(-MAX_HISTORY);
}
