import Anthropic from '@anthropic-ai/sdk';

/** A failed Claude request, with a message that can be shown as it is. */
export class ClaudeError extends Error {}

/** Errors that do not come from the Claude API are returned unchanged. */
export function toClaudeError(error: unknown): unknown {
  const message = explain(error);
  return message ? new ClaudeError(message, { cause: error }) : error;
}

function explain(error: unknown): string | null {
  if (error instanceof Anthropic.AuthenticationError) {
    return 'Claude rejected the key. Check ANTHROPIC_API_KEY in .env.';
  }
  if (error instanceof Anthropic.RateLimitError) {
    return 'The Claude rate or spend limit is reached. Try again later or check the Console.';
  }
  if (error instanceof Anthropic.APIConnectionError) {
    return 'Could not reach the Claude API. Check the connection.';
  }
  if (error instanceof Anthropic.APIError) {
    return `Claude API error ${error.status}: ${error.message}`;
  }
  return null;
}
