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

/** Without motion the answer appears as it arrives. */
let isMotionReduced = true;

beforeEach(() => {
  isMotionReduced = true;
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
  await screen.findByText(/consult my notes/);
  ask('And why?');
  expect(fetchMock).toHaveBeenCalledTimes(1);
});
