import { z } from 'zod';
import { EMBEDDING_MODEL_NAMES } from '../embeddings/models.js';
import { SEARCH_METHODS } from '../search/search-method.js';

const port = z.coerce.number().int().min(1).max(65535);

// Compose passes an empty string when a key is not set.
const optionalKey = z
  .string()
  .optional()
  .transform((value) => value || undefined);

const effort = z.enum(['low', 'medium', 'high', 'xhigh', 'max']);
export type Effort = z.infer<typeof effort>;

const envSchema = z.object({
  PORT: port.default(3000),
  POSTGRES_HOST: z.string().min(1).default('localhost'),
  POSTGRES_PORT: port.default(5432),
  POSTGRES_USER: z.string().min(1),
  POSTGRES_PASSWORD: z.string().min(1),
  POSTGRES_DB: z.string().min(1),
  EMBEDDING_MODEL: z.enum(EMBEDDING_MODEL_NAMES).default('bge-small-en-v1.5'),
  SEARCH_METHOD: z.enum(SEARCH_METHODS).default('hybrid'),
  RERANK_MODEL: z.string().min(1).default('rerank-3'),
  /** Needed only for Voyage embedding models and for reranking. */
  VOYAGE_API_KEY: optionalKey,
  ANTHROPIC_API_KEY: optionalKey,
  ANSWER_MODEL: z.string().min(1).default('claude-haiku-5-5'),
  ANSWER_EFFORT: effort.default('medium'),
  /** How many chunks search finds for Claude, and how many around each are added to it. */
  ANSWER_PASSAGES: z.coerce.number().int().min(1).max(30).default(5),
  ANSWER_NEIGHBOURS: z.coerce.number().int().min(0).max(5).default(2),
  /** Turns follow-up questions into ones that make sense on their own. */
  REWRITE_MODEL: z.string().min(1).default('claude-haiku-5-5'),
  REWRITE_EFFORT: effort.default('medium'),
  /** Grades answers in the evals. Changing it makes runs incomparable. */
  JUDGE_MODEL: z.string().min(1).default('claude-sonnet-5-6'),
  JUDGE_EFFORT: effort.default('medium'),
});

export type Env = z.infer<typeof envSchema>;

/** Validates environment variables. Errors name the variables but never print their values. */
export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const result = envSchema.safeParse(source);
  if (!result.success) {
    const names = [...new Set(result.error.issues.map((issue) => issue.path.join('.')))];
    throw new Error(`Invalid or missing environment variables: ${names.join(', ')}`);
  }
  return result.data;
}
