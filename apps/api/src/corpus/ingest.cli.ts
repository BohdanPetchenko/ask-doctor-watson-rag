import { fileURLToPath } from 'node:url';
import { loadEnv } from '../config/env.js';
import { createKnex } from '../database/knex.js';
import { DEFAULT_CHUNKING } from './chunk.js';
import { downloadBooks, readBook } from './download.js';
import { BOOKS } from './manifest.js';
import { parseBook, type Work } from './parse.js';
import { storeCorpus } from './store.js';

const RAW_DIRECTORY = fileURLToPath(new URL('../../../../data/raw', import.meta.url));

await downloadBooks(
  BOOKS.map((book) => book.gutenbergId),
  RAW_DIRECTORY,
);
const works: Work[] = [];
for (const book of BOOKS) {
  works.push(...parseBook(book, await readBook(RAW_DIRECTORY, book.gutenbergId)));
}

const knex = createKnex(loadEnv());
try {
  const counts = await storeCorpus(knex, works, DEFAULT_CHUNKING);
  console.log(
    `Stored ${counts.works} works, ${counts.sections} sections, ${counts.chunks} chunks.`,
  );
} finally {
  await knex.destroy();
}
