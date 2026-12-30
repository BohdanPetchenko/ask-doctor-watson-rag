import type Anthropic from '@anthropic-ai/sdk';

/** Dollars per million tokens, from the Claude pricing page on 2026-12-30. */
const PRICES: Record<string, { input: number; output: number }> = {
  // For prompts of up to 100,000 tokens; longer ones cost more.
  'claude-haiku-5-5': { input: 0.1, output: 0.5 },
  'claude-sonnet-5-6': { input: 2, output: 10 },
};

/** Null for a model without a known price: an unknown cost must not look like zero. */
export function costInDollars(
  model: string,
  usage: Pick<Anthropic.Usage, 'input_tokens' | 'output_tokens'>,
): number | null {
  const price = PRICES[model];
  if (!price) return null;
  return (usage.input_tokens * price.input + usage.output_tokens * price.output) / 1_000_000;
}
