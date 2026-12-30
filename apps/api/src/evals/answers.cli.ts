import { parseArgs } from 'node:util';
import { runCli } from '../cli.js';
import { AnswerEvalService } from './answer-eval.service.js';
import { type AnswerMetrics, type AnswerOutcome, isCorrect } from './answer-metrics.js';
import { compareAnswerRuns } from './answer-runs.js';

// Usage: npm run eval:answers -- --yes            all questions; without --yes only the estimate
//        npm run eval:answers -- --ids toby,...   some questions, printed in full and not saved
const { values: args } = parseArgs({
  options: { ids: { type: 'string' }, yes: { type: 'boolean', default: false } },
});

const dollars = (cost: number | null) => (cost === null ? 'price unknown' : `$${cost.toFixed(4)}`);
const rounded = (metrics: AnswerMetrics) => ({
  questions: metrics.questions,
  correct: metrics.correct.toFixed(3),
  partial: metrics.partial.toFixed(3),
  grounded: metrics.grounded.toFixed(3),
  verbatimQuotes: metrics.verbatimQuotes.toFixed(3),
});

await runCli(async (app) => {
  const evals = app.get(AnswerEvalService);
  const ids = args.ids?.split(',');
  const estimate = await evals.estimateCost(ids);
  console.log(`${estimate.questions} questions, about ${dollars(estimate.cost)} for Claude.`);
  if (!ids && !args.yes) {
    console.log('Nothing was sent. To run it: npm run eval:answers -- --yes');
    return;
  }

  const { run, failures, previous, fileName } = await evals.run(ids);
  const toExplain = ids
    ? run.outcomes
    : run.outcomes.filter((o) => !isCorrect(o) || o.unsupported.length > 0);
  for (const outcome of toExplain) print(outcome);
  console.table({
    ...Object.fromEntries(
      Object.entries(run.metricsByCategory).map(([name, metrics]) => [name, rounded(metrics)]),
    ),
    all: rounded(run.metrics),
  });
  const { answers, judge } = run.cost;
  console.log(`Claude: answers ${dollars(answers)}, judge ${dollars(judge)}`);
  console.log(`Voyage: ${run.tokens.embedding + run.tokens.rerank} tokens`);

  for (const { id, error } of failures) console.error(`FAILED ${id}: ${String(error)}`);
  if (failures.length) process.exitCode = 1;
  if (fileName) {
    console.log(`\n${previous ? compareAnswerRuns(previous, run).join('\n') : 'No previous run.'}`);
    console.log(`\nSaved evals/runs/${fileName}`);
  } else {
    console.log('\nNot saved: only complete runs can be compared.');
  }
});

function print(outcome: AnswerOutcome): void {
  const { id, category, correctness, factsInPassages, factsTotal } = outcome;
  const facts = factsTotal ? `, search found ${factsInPassages} of ${factsTotal} facts` : '';
  console.log(`\n[${id}] ${category}: ${correctness}${facts}`);
  if (outcome.rewritten) console.log(`  asked as: ${outcome.rewritten}`);
  console.log(`  ${outcome.answer.replaceAll('\n', '\n  ')}`);
  for (const text of outcome.missing) console.log(`  missing: ${text}`);
  for (const text of outcome.unsupported) console.log(`  unsupported: ${text}`);
  if (outcome.rejectedQuotes) console.log(`  quotes not verbatim: ${outcome.rejectedQuotes}`);
  console.log(`  judge: ${outcome.reason}`);
}
