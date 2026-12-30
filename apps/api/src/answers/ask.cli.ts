import { parseArgs } from 'node:util';
import { ClaudeError } from '../claude/claude-error.js';
import { runCli } from '../cli.js';
import { EmbeddingsService } from '../embeddings/embeddings.service.js';
import { QuestionsService } from '../evals/questions.service.js';
import { type Answer, AnswersService } from './answers.service.js';

const USAGE = `Usage: npm run ask -- "your question"
       npm run ask -- --ids toby,rache-meaning   (questions from evals/questions.json)`;

const { values, positionals } = parseArgs({
  options: { ids: { type: 'string' } },
  allowPositionals: true,
});
const typed = positionals.join(' ').trim();
if (!typed === !values.ids) throw new Error(USAGE);

await runCli(async (app) => {
  let cost = 0;
  try {
    await app.get(EmbeddingsService).assertFullyEmbedded();
    const selected = values.ids
      ? await app.get(QuestionsService).getByIds(values.ids.split(','))
      : [{ id: null, question: typed, standalone: undefined, answer: null }];
    for (const { id, question, standalone, answer: reference } of selected) {
      const query = standalone ?? question;
      const answer = await app.get(AnswersService).ask(query);
      cost += answer.usage.cost ?? 0;
      console.log(`\n${id ? `[${id}] ` : ''}${query}\n`);
      print(answer);
      if (reference) console.log(`Reference: ${reference}`);
    }
  } catch (error) {
    if (!(error instanceof ClaudeError)) throw error;
    console.error(error.message);
    process.exitCode = 1;
  } finally {
    if (values.ids) console.log(`\nTotal: $${cost.toFixed(4)}`);
  }
});

function print({ text, citations, rejectedCitations, usage }: Answer): void {
  console.log(`${text}\n`);
  for (const { title, label, quote } of citations) {
    console.log(`  - ${[title, label].filter(Boolean).join(' | ')}: ${quote}`);
  }
  if (!citations.length) console.log('  (no sources)');
  if (rejectedCitations) console.log(`  WARNING: ${rejectedCitations} citations were not verbatim`);
  const price = usage.cost === null ? 'price unknown' : `$${usage.cost.toFixed(5)}`;
  console.log(`\n${usage.inputTokens} input + ${usage.outputTokens} output tokens, ${price}`);
}
