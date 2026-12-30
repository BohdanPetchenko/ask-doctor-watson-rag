import { z } from 'zod';
import { EMBEDDING_MODEL_NAMES } from '../embeddings/models.js';
import { SEARCH_METHODS } from '../search/search-method.js';

const port = z.coerce.number().int().min(1).max(65535);

const envSchema = z.object({
  PORT: port.default(3000),
  POSTGRES_HOST: z.string().min(1).default('localhost'),
  POSTGRES_PORT: port.default(5432),
  POSTGRES_USER: z.string().min(1),
  POSTGRES_PASSWORD: z.string().min(1),
  POSTGRES_DB: z.string().min(1),
  EMBEDDING_MODEL: z.enum(EMBEDDING_MODEL_NAMES).default('bge-small-en-v1.5'),
  SEARCH_METHOD: z.enum(SEARCH_METHODS).default('hybrid'),
  // Compose passes an empty string when the key is not set.
  ANTHROPIC_API_KEY: z
    .string()
    .optional()
    .transform((value) => value || undefined),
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
