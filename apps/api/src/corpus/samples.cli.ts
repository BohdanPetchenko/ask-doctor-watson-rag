import { loadEnv } from '../config/env.js';
import { createKnex } from '../database/knex.js';

interface SampleRow {
  id: number;
  title: string;
  collection: string | null;
  label: string | null;
  position: number;
  char_start: number;
  char_end: number;
  word_count: number;
  content: string;
}

// Usage: npm run corpus:samples -- [chunk id ...]. Without ids, prints three random chunks.
const ids = process.argv.slice(2).map(Number);
if (ids.some((id) => !Number.isInteger(id))) throw new Error('Chunk ids must be integers');

const knex = createKnex(loadEnv());
try {
  const { rows: stats } = await knex.raw<{ rows: object[] }>(`
    SELECT count(*)::int AS chunks, min(word_count) AS min_words,
           percentile_cont(0.5) WITHIN GROUP (ORDER BY word_count) AS median_words,
           max(word_count) AS max_words
    FROM chunks`);
  console.table(stats);

  const query = knex('chunks as c')
    .join('sections as s', 's.id', 'c.section_id')
    .join('works as w', 'w.id', 's.work_id')
    .select<SampleRow[]>('c.*', 's.label', 'w.title', 'w.collection');
  const rows = await (ids.length
    ? query.whereIn('c.id', ids).orderBy('c.id')
    : query.orderByRaw('random()').limit(3));

  for (const row of rows) {
    const source = [row.title, row.label, row.collection && `from ${row.collection}`];
    console.log(`\n=== Chunk ${row.id}: ${source.filter(Boolean).join(' | ')}`);
    console.log(
      `    no. ${row.position} in section, chars ${row.char_start}-${row.char_end}, ${row.word_count} words\n`,
    );
    console.log(row.content);
  }
} finally {
  await knex.destroy();
}
