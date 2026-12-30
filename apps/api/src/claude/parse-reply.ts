import type Anthropic from '@anthropic-ai/sdk';
import type { z } from 'zod';

/** Null when Claude's safety filters stopped the reply. It may then end halfway, so it is dropped. */
export function parseReply<T>(message: Anthropic.Message, schema: z.ZodType<T>): T | null {
  if (message.stop_reason === 'refusal') return null;
  const json = message.content
    .filter((block) => block.type === 'text')
    .map((block) => block.text)
    .join('');
  // The format is guaranteed only for a reply that was finished.
  if (message.stop_reason !== 'end_turn' || !json) {
    throw new Error(`Claude did not finish the reply (stop reason: ${message.stop_reason})`);
  }
  return schema.parse(JSON.parse(json));
}
