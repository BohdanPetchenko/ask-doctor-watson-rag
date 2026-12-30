import Anthropic from '@anthropic-ai/sdk';
import { afterEach, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { toClaudeError } from '../src/claude/claude-error.js';
import { ClaudeClient } from '../src/claude/claude.client.js';
import { parseReply } from '../src/claude/parse-reply.js';
import { costInDollars } from '../src/claude/pricing.js';
import { loadEnv } from '../src/config/env.js';

const required = { POSTGRES_USER: 'u', POSTGRES_PASSWORD: 'p', POSTGRES_DB: 'd' };
const schema = z.object({ ok: z.boolean() });
const request = {
  model: 'claude-haiku-5-5',
  effort: 'medium',
  maxTokens: 10,
  system: 's',
  prompt: 'p',
  schema,
} as const;
const message = (text: string, stop_reason = 'end_turn') =>
  ({
    content: [
      { type: 'thinking', thinking: '' },
      { type: 'text', text },
    ],
    stop_reason,
    usage: { input_tokens: 1000, output_tokens: 100 },
  }) as Anthropic.Message;

afterEach(() => vi.unstubAllGlobals());

it('asks for JSON of the given shape and counts the cost', async () => {
  const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(Response.json(message('{"ok":true}')));
  vi.stubGlobal('fetch', fetchMock);
  const client = new ClaudeClient(loadEnv({ ...required, ANTHROPIC_API_KEY: 'key' }));
  const { reply, usage } = await client.ask(request);
  expect(reply).toEqual({ ok: true });
  expect(usage.cost).toBeCloseTo(0.00015);
  const body = JSON.parse(fetchMock.mock.lastCall?.[1]?.body as string) as object;
  expect(body).toMatchObject({
    model: 'claude-haiku-5-5',
    output_config: { effort: 'medium', format: { type: 'json_schema' } },
    messages: [{ role: 'user', content: 'p' }],
  });
});

/** A streamed reply as the API sends it. */
function streamed(parts: string[], stop_reason: string): Response {
  const events = [
    { type: 'message_start', message: { ...message(''), content: [], stop_reason: null } },
    { type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } },
    ...parts.map((text) => ({
      type: 'content_block_delta',
      index: 0,
      delta: { type: 'text_delta', text },
    })),
    { type: 'content_block_stop', index: 0 },
    { type: 'message_delta', delta: { stop_reason }, usage: { output_tokens: 100 } },
    { type: 'message_stop' },
  ];
  const body = events.map((e) => `event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`).join('');
  return new Response(body, { headers: { 'content-type': 'text/event-stream' } });
}

it('streams the reply and still drops one that was filtered halfway', async () => {
  const fetchMock = vi.fn<typeof fetch>();
  vi.stubGlobal('fetch', fetchMock);
  const client = new ClaudeClient(loadEnv({ ...required, ANTHROPIC_API_KEY: 'key' }));
  const onText = vi.fn();

  fetchMock.mockResolvedValueOnce(streamed(['{"ok"', ':true}'], 'end_turn'));
  const { reply, usage } = await client.ask(request, { onText });
  expect(onText.mock.calls).toEqual([['{"ok"'], ['{"ok":true}']]);
  expect(reply).toEqual({ ok: true });
  expect(usage).toMatchObject({ inputTokens: 1000, outputTokens: 100 });

  fetchMock.mockResolvedValueOnce(streamed(['{"ok":tr'], 'refusal'));
  expect((await client.ask(request, { onText })).reply).toBeNull();
});

it('drops a filtered reply and rejects an unfinished or malformed one', () => {
  expect(parseReply(message('{"ok":tr', 'refusal'), schema)).toBeNull();
  expect(() => parseReply(message('{"ok":tr', 'max_tokens'), schema)).toThrow('max_tokens');
  expect(() => parseReply(message(''), schema)).toThrow('did not finish');
  expect(() => parseReply(message('{"ok":1}'), schema)).toThrow();
});

it('needs a key, and explains errors of the API only', async () => {
  const client = new ClaudeClient(loadEnv(required));
  await expect(client.ask(request)).rejects.toThrow('ANTHROPIC_API_KEY');
  const explained = (status: number) =>
    String(toClaudeError(Anthropic.APIError.generate(status, { error: {} }, 'no', new Headers())));
  expect(explained(401)).toContain('ANTHROPIC_API_KEY');
  expect(explained(429)).toContain('limit');
  expect(explained(400)).toContain('400');
  const other = new Error('other');
  expect(toClaudeError(other)).toBe(other);
});

it('does not report an unknown price as free', () => {
  expect(costInDollars('some-model', { input_tokens: 1, output_tokens: 1 })).toBeNull();
});
