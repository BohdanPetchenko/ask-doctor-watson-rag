import { z } from 'zod';

/** The web app sends as many. Older messages rarely matter, but every one of them costs tokens. */
const MAX_HISTORY = 6;

const messageSchema = z.object({
  role: z.enum(['user', 'assistant']),
  content: z.string().trim().min(1).max(5_000),
});

export const chatRequestSchema = z.object({
  question: z.string().trim().min(1).max(1_000),
  /** Earlier messages, oldest first. The browser keeps them, the server stores nothing. */
  history: z.array(messageSchema).max(MAX_HISTORY).default([]),
});

export type ChatMessage = z.infer<typeof messageSchema>;
export type ChatRequest = z.infer<typeof chatRequestSchema>;
