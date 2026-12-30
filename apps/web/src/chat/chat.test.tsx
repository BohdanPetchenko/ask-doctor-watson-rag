import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { App } from '../App';
import type { ChatEvent } from './chat-api';

const encoder = new TextEncoder();
const fetchMock = vi.fn<typeof fetch>();

/** A reply whose events are sent by the test, in chunks that need not match the events. */
function openReply() {
  let controller!: ReadableStreamDefaultController<Uint8Array>;
  const body = new ReadableStream<Uint8Array>({ start: (c) => void (controller = c) });
  fetchMock.mockResolvedValueOnce(new Response(body));
  const write = (text: string) => controller.enqueue(encoder.encode(text));
  return {
    write,
    send: (event: ChatEvent) => write(`id: 1\ndata: ${JSON.stringify(event)}\n\n`),
    close: () => controller.close(),
  };
}

const done = (text: string): ChatEvent => ({
  type: 'done',
  text,
  citations: [
    { chunkId: 1, title: 'The Sign of the Four', label: 'Chapter 1: X', quote: 'It was.' },
  ],
  rejectedCitations: 0,
});

function ask(question: string) {
  const input = screen.getByRole('textbox', { name: 'Your question' });
  fireEvent.change(input, { target: { value: question } });
  fireEvent.keyDown(input, { key: 'Enter' });
}

const sentBody = () => JSON.parse(fetchMock.mock.lastCall?.[1]?.body as string) as unknown;

/** A voice whose events are sent by the test. */
class FakeUtterance {
  voice = null;
  lang = '';
  onstart?: () => void;
  onboundary?: (event: { name: string; charIndex: number; charLength: number }) => void;
  onend?: () => void;
  onerror?: (event: { error: string }) => void;
  constructor(readonly text: string) {}
}
const utterances: FakeUtterance[] = [];
const synthesis = {
  getVoices: () => [],
  speak: (utterance: FakeUtterance) => void utterances.push(utterance),
  cancel: vi.fn(),
};
const toggleVoice = () =>
  fireEvent.click(screen.getByRole('button', { name: 'Read answers aloud' }));

/** Without motion the answer appears as it arrives. */
let isMotionReduced = true;

beforeEach(() => {
  isMotionReduced = true;
  utterances.length = 0;
  synthesis.cancel.mockReset();
  vi.stubGlobal('speechSynthesis', synthesis);
  vi.stubGlobal('SpeechSynthesisUtterance', FakeUtterance);
  vi.stubGlobal('matchMedia', () => ({
    matches: isMotionReduced,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => {
  cleanup();
  fetchMock.mockReset();
  vi.unstubAllGlobals();
});

it('streams the answer, then shows its sources', async () => {
  const reply = openReply();
  render(<App />);
  ask('Who?');
  await screen.findByText(/consult my notes/);

  // One event split across two chunks.
  reply.write('data: {"type":"delta","te');
  reply.write('xt":"It was "}\n\n');
  await screen.findByText(/It was/);
  expect(screen.queryByText(/consult my notes/)).toBeNull();
  expect(screen.queryByText(/from the stories/)).toBeNull();

  reply.send(done('It was Moran.'));
  const sources = await screen.findByRole('button', { name: '1 line from the stories' });
  expect(await screen.findByText('“It was.”')).toBeTruthy();
  expect(screen.getByText('The Sign of the Four')).toBeTruthy();
  expect(screen.getByText(/It was Moran/)).toBeTruthy();
  fireEvent.click(sources);
  await waitFor(() => expect(screen.queryByText('“It was.”')).toBeNull());
});

it('tells the answer at an even pace and shows the sources at the end', async () => {
  isMotionReduced = false;
  const reply = openReply();
  const { container } = render(<App />);
  const mood = () => container.querySelector('[data-mood]')?.getAttribute('data-mood');
  expect(mood()).toBe('idle');
  ask('Who?');
  await waitFor(() => expect(mood()).toBe('thinking'));

  reply.send(done('It was Colonel Moran.'));
  await waitFor(() => expect(mood()).toBe('speaking'));
  await screen.findByText(/It was/);
  expect(screen.queryByText(/Moran\./)).toBeNull();
  expect(screen.queryByText(/from the stories/)).toBeNull();

  await screen.findByText(/It was Colonel Moran\./, undefined, { timeout: 3000 });
  await screen.findByText(/from the stories/);
  expect(mood()).toBe('idle');
});

it('reads the answer aloud and shows the words as they are read', async () => {
  isMotionReduced = false;
  const reply = openReply();
  render(<App />);
  toggleVoice();
  expect(utterances.map(({ text }) => text)).toEqual(['At your service.']);
  ask('Who?');
  reply.send({ type: 'delta', text: 'It was Dr. Roylott. He' });
  await waitFor(() => expect(utterances).toHaveLength(2));
  expect(utterances[1]?.text).toBe('It was Dr. Roylott. ');

  act(() => {
    utterances[1]?.onstart?.();
    utterances[1]?.onboundary?.({ name: 'word', charIndex: 3, charLength: 3 });
  });
  await screen.findByText('It was');
  reply.send(done('It was Dr. Roylott. He kept a snake.'));
  await waitFor(() => expect(utterances).toHaveLength(3));
  expect(screen.getByText('It was')).toBeTruthy();
  expect(screen.queryByText(/from the stories/)).toBeNull();

  act(() => {
    utterances[1]?.onend?.();
    utterances[2]?.onstart?.();
    utterances[2]?.onend?.();
  });
  await screen.findByText(/kept a snake\./, undefined, { timeout: 3000 });
  await screen.findByText(/from the stories/);

  fireEvent.click(screen.getByRole('button', { name: 'New conversation' }));
  expect(synthesis.cancel).toHaveBeenCalled();
});

it('follows the time when the voice does not report the words', async () => {
  isMotionReduced = false;
  render(<App />);
  toggleVoice();
  const reply = openReply();
  ask('Who?');
  reply.send(done('Colonel Moran.'));
  await waitFor(() => expect(utterances).toHaveLength(2));
  act(() => utterances[1]?.onstart?.());
  await screen.findByText(/^Colonel M?/, undefined, { timeout: 2000 });
  await screen.findByText(/Moran\./, undefined, { timeout: 2000 });
});

it('shows the answer as usual when the voice does not work or is switched off', async () => {
  isMotionReduced = false;
  render(<App />);
  toggleVoice();
  const first = openReply();
  ask('Who?');
  first.send(done('Moran.'));
  await waitFor(() => expect(utterances).toHaveLength(2));
  expect(screen.queryByText(/Moran/)).toBeNull();
  act(() => utterances[1]?.onend?.());
  await screen.findByText(/Moran\./);

  const second = openReply();
  ask('Where?');
  second.send(done('In London.'));
  await waitFor(() => expect(utterances).toHaveLength(3));
  toggleVoice();
  await screen.findByText(/In London\./);
  expect(utterances).toHaveLength(3);
});

it('shows the rest of the answer when the voice falls silent between two sentences', async () => {
  isMotionReduced = false;
  render(<App />);
  toggleVoice();
  const reply = openReply();
  ask('Who?');
  reply.send(done('It was he. He ran.'));
  await waitFor(() => expect(utterances).toHaveLength(3));
  act(() => {
    utterances[1]?.onstart?.();
    utterances[1]?.onend?.();
  });
  await screen.findByText(/It was he\./);
  expect(screen.queryByText(/He ran/)).toBeNull();
  // The second sentence never begins.
  await screen.findByText(/He ran\./, undefined, { timeout: 6000 });
  await screen.findByText(/from the stories/);
}, 10_000);

it('stops reading an answer that is withdrawn and reads the new one', async () => {
  isMotionReduced = false;
  render(<App />);
  toggleVoice();
  const reply = openReply();
  ask('Who?');
  reply.send({ type: 'delta', text: 'It was he. And ' });
  await waitFor(() => expect(utterances).toHaveLength(2));
  act(() => utterances[1]?.onstart?.());
  synthesis.cancel.mockReset();
  reply.send(done('I must keep my silence.'));
  await waitFor(() => expect(utterances).toHaveLength(3));
  expect(synthesis.cancel).toHaveBeenCalled();
  expect(utterances[2]?.text).toBe('I must keep my silence.');

  // The browser reports the end of the cancelled sentence, which must not count.
  act(() => {
    utterances[1]?.onerror?.({ error: 'interrupted' });
    utterances[2]?.onstart?.();
    utterances[2]?.onend?.();
  });
  await screen.findByText(/keep my silence\./, undefined, { timeout: 3000 });
});

it('sends earlier turns and shows how a follow-up was understood', async () => {
  render(<App />);
  const first = openReply();
  ask('Who was arrested?');
  first.send(done('Moran.'));
  await screen.findByText(/from the stories/);

  const second = openReply();
  ask('Why him?');
  second.send({ type: 'rewritten', question: 'Why was Moran arrested?' });
  await screen.findByText(/Why was Moran arrested/);
  // The sources of an earlier answer are folded.
  expect(screen.queryByText('“It was.”')).toBeNull();
  expect(sentBody()).toEqual({
    question: 'Why him?',
    history: [
      { role: 'user', content: 'Who was arrested?' },
      { role: 'assistant', content: 'Moran.' },
    ],
  });
});

it('explains a failure and asks the same question again', async () => {
  render(<App />);
  openReply().send({ type: 'error', message: 'The limit is reached.' });
  // The reply above is already waiting for this request.
  ask('Who?');
  await screen.findByText('The limit is reached.');

  const second = openReply();
  fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
  second.send(done('Moran.'));
  await screen.findByText(/Moran\./);
  expect(screen.queryByText('The limit is reached.')).toBeNull();
  // The failed attempt is not a part of the conversation.
  expect(sentBody()).toEqual({ question: 'Who?', history: [] });
});

it.each([
  ['an unreachable API', () => fetchMock.mockRejectedValueOnce(new TypeError('x')), /Could not/],
  [
    'a down API',
    () => fetchMock.mockResolvedValueOnce(new Response('', { status: 502 })),
    /Could not/,
  ],
  [
    'a rejected question',
    () => fetchMock.mockResolvedValueOnce(new Response('', { status: 400 })),
    /400/,
  ],
  [
    'too many questions',
    () => fetchMock.mockResolvedValueOnce(new Response('', { status: 429 })),
    /wait a minute/,
  ],
  ['an answer that stops halfway', () => openReply().close(), /cut off/],
])('reports %s', async (_name, prepare, message) => {
  prepare();
  render(<App />);
  ask('Who?');
  expect(await screen.findByText(message)).toBeTruthy();
});

it('starts over and stops the running request', async () => {
  const reply = openReply();
  render(<App />);
  ask('Who?');
  reply.send({ type: 'delta', text: 'It was' });
  await screen.findByText(/It was/);
  fireEvent.click(screen.getByRole('button', { name: 'New conversation' }));
  await waitFor(() => expect(screen.queryByText(/It was/)).toBeNull());
  expect(fetchMock.mock.lastCall?.[1]?.signal?.aborted).toBe(true);
  expect(screen.getByText(/Which of our cases/)).toBeTruthy();
});

it('opens at the top of the welcome when it does not fit', async () => {
  const height = vi.spyOn(Element.prototype, 'scrollHeight', 'get').mockReturnValue(400);
  try {
    render(<App />);
    const view = screen.getByText(/Which of our cases/).closest('[tabindex="0"]')!;
    expect(view.scrollTop).toBe(0);
    // A conversation is still followed to its end.
    openReply();
    ask('Who?');
    await screen.findByText(/consult my notes/);
    expect(view.scrollTop).toBe(400);
  } finally {
    height.mockRestore();
  }
});

it('does not send an empty question or a second one while busy', async () => {
  render(<App />);
  ask('   ');
  expect(fetchMock).not.toHaveBeenCalled();
  openReply();
  ask('Who?');
  await screen.findByText(/consult my notes/);
  ask('And why?');
  expect(fetchMock).toHaveBeenCalledTimes(1);
});
