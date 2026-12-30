export interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

export interface Citation {
  chunkId: number;
  title: string;
  /** Chapter of a novel. */
  label: string | null;
  quote: string;
}

/** Mirrors ChatEvent of the API. */
export type ChatEvent =
  | { type: 'rewritten'; question: string }
  | { type: 'delta'; text: string }
  | { type: 'done'; text: string; citations: Citation[]; rejectedCitations: number }
  | { type: 'error'; message: string };

/** A failure with a message for the reader. */
export class ChatError extends Error {}

const UNREACHABLE = 'Could not reach the API. Is it running?';

/** EventSource can only send GET requests, so the stream is read by hand. */
export async function* streamReply(
  question: string,
  history: ChatMessage[],
  signal: AbortSignal,
): AsyncGenerator<ChatEvent> {
  const response = await fetch('/api/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ question, history }),
    signal,
  }).catch((error: unknown) => {
    throw signal.aborted ? error : new ChatError(UNREACHABLE);
  });
  // The proxy of the dev server answers with a 5xx when the API is down.
  if (response.status >= 500) throw new ChatError(UNREACHABLE);
  if (response.status === 429) {
    throw new ChatError('That was a great many questions. Please wait a minute.');
  }
  if (!response.ok || !response.body) {
    throw new ChatError(`The API did not accept the question (HTTP ${response.status}).`);
  }
  yield* readEvents(response.body);
}

/** Reads the `data` of server-sent events. The API puts everything there, as one line of JSON. */
async function* readEvents(body: ReadableStream<Uint8Array>): AsyncGenerator<ChatEvent> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      // The last line may continue in the next chunk.
      buffer = lines.pop() ?? '';
      for (const line of lines) {
        if (line.startsWith('data:')) yield JSON.parse(line.slice(5)) as ChatEvent;
      }
    }
  } finally {
    reader.releaseLock();
  }
}
