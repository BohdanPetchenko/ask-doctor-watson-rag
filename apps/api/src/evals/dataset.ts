import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import type { Knex } from 'knex';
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

export async function loadDataset(path: string): Promise<Dataset> {
  const questions = z
    .array(questionSchema)
    .refine((items) => new Set(items.map((item) => item.id)).size === items.length, 'duplicate ids')
    .parse(JSON.parse(await readFile(path, 'utf8')));
  // Hashing the parsed data ignores formatting.
  const hash = createHash('sha256').update(JSON.stringify(questions)).digest('hex').slice(0, 12);
  return { questions, hash };
}

/** Every quote must exist in its work and fit in a chunk; otherwise search could never find it. */
export async function assertEvidenceExists(knex: Knex, questions: EvalQuestion[]): Promise<void> {
  const problems: string[] = [];
  for (const { id, evidence } of questions) {
    for (const { work, quote } of evidence.flatMap((fact) => fact.anyOf)) {
      const { rows } = await knex.raw<{ rows: { in_text: boolean; in_chunk: boolean }[] }>(
        `SELECT coalesce(bool_or(strpos(s.content, :quote) > 0), false) AS in_text,
                coalesce(bool_or(EXISTS (
                  SELECT 1 FROM chunks c WHERE c.section_id = s.id AND strpos(c.content, :quote) > 0
                )), false) AS in_chunk
         FROM sections s JOIN works w ON w.id = s.work_id WHERE w.title = :work`,
        { work, quote },
      );
      if (!rows[0]?.in_text) problems.push(`${id}: not in "${work}": ${quote}`);
      else if (!rows[0].in_chunk) problems.push(`${id}: split between chunks: ${quote}`);
    }
  }
  if (problems.length) throw new Error(`Invalid evidence:\n${problems.join('\n')}`);
}
