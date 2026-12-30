import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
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

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock);
  Element.prototype.scrollIntoView = vi.fn();
});
afterEach(() => {
  cleanup();
  fetchMock.mockReset();
  vi.unstubAllGlobals();
});

it('streams the answer, then shows its sources on demand', async () => {
  const reply = openReply();
  render(<App />);
  ask('Who?');
  await screen.findByText(/consulting his notes/);

  // One event split across two chunks.
  reply.write('data: {"type":"delta","te');
  reply.write('xt":"It was "}\n\n');
  await screen.findByText(/It was/);
  expect(screen.queryByText(/consulting his notes/)).toBeNull();
  expect(screen.queryByText(/Sources/)).toBeNull();

  reply.send(done('It was Moran.'));
  fireEvent.click(await screen.findByRole('button', { name: 'Sources (1)' }));
  expect(await screen.findByText('“It was.”')).toBeTruthy();
  expect(screen.getByText('The Sign of the Four')).toBeTruthy();
  expect(screen.getByText(/It was Moran/)).toBeTruthy();
});

it('sends earlier turns and shows how a follow-up was understood', async () => {
  render(<App />);
  const first = openReply();
  ask('Who was arrested?');
  first.send(done('Moran.'));
  await screen.findByText(/Sources/);

  const second = openReply();
  ask('Why him?');
  second.send({ type: 'rewritten', question: 'Why was Moran arrested?' });
  await screen.findByText(/Why was Moran arrested/);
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

it('does not send an empty question or a second one while busy', async () => {
  render(<App />);
  ask('   ');
  expect(fetchMock).not.toHaveBeenCalled();
  openReply();
  ask('Who?');
  await screen.findByText(/consulting his notes/);
  ask('And why?');
  expect(fetchMock).toHaveBeenCalledTimes(1);
});
