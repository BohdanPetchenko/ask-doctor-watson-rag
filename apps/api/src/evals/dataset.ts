import { createHash } from 'node:crypto';
import { z } from 'zod';

const quoteSchema = z.strictObject({
  work: z.string(),
  /** Verbatim passage of the stored text, short enough to fit in one chunk. */
  quote: z.string().min(10),
});

/** One fact the answer needs. The stories may state it in several places: any of them will do. */
const evidenceSchema = z.strictObject({ anyOf: z.array(quoteSchema).min(1) });

const questionSchema = z
  .strictObject({
    id: z.string().regex(/^[a-z0-9-]+$/),
    category: z.enum(['fact', 'multi', 'follow-up', 'unanswerable', 'off-topic']),
    /** Earlier messages. Follow-up questions only. */
    history: z
      .array(z.strictObject({ role: z.enum(['user', 'assistant']), content: z.string() }))
      .optional(),
    question: z.string(),
    /** The follow-up question rewritten so that it makes sense without the history. */
    standalone: z.string().optional(),
    /** Reference answer, or what a good refusal should say. */
    answer: z.string(),
    evidence: z.array(evidenceSchema),
  })
  .superRefine((item, ctx) => {
    const isAnswerable = item.category !== 'unanswerable' && item.category !== 'off-topic';
    const fail = (message: string) => ctx.addIssue({ code: 'custom', message });
    if (isAnswerable !== item.evidence.length > 0) fail('evidence does not match the category');
    if (item.category === 'multi' && item.evidence.length < 2) fail('multi needs 2+ facts');
    if ((item.category === 'follow-up') !== Boolean(item.history && item.standalone)) {
      fail('history and standalone are for follow-up questions only');
    }
  });

export type EvalQuestion = z.infer<typeof questionSchema>;
export type Evidence = z.infer<typeof evidenceSchema>;

export interface Dataset {
  questions: EvalQuestion[];
  /** Changes with any edit, which makes results incomparable. */
  hash: string;
}

export function parseDataset(json: string): Dataset {
  const questions = z
    .array(questionSchema)
    .refine((items) => new Set(items.map((item) => item.id)).size === items.length, 'duplicate ids')
    .parse(JSON.parse(json));
  // Hashing the parsed data ignores formatting.
  const hash = createHash('sha256').update(JSON.stringify(questions)).digest('hex').slice(0, 12);
  return { questions, hash };
}
