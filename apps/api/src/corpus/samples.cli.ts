import { runCli } from '../cli.js';
import { CorpusService } from './corpus.service.js';

// Usage: npm run corpus:samples -- [chunk id ...]. Without ids, prints three random chunks.
const ids = process.argv.slice(2).map(Number);
if (ids.some((id) => !Number.isInteger(id))) throw new Error('Chunk ids must be integers');

await runCli(async (app) => {
  const { stats, samples } = await app.get(CorpusService).getSamples(ids);
  console.table(stats);
  for (const row of samples) {
    const source = [row.title, row.label, row.collection && `from ${row.collection}`];
    console.log(`\n=== Chunk ${row.id}: ${source.filter(Boolean).join(' | ')}`);
    console.log(
      `    no. ${row.position} in section, chars ${row.char_start}-${row.char_end}, ${row.word_count} words\n`,
    );
    console.log(row.content);
  }
});
