import type { Knex } from 'knex';
import { type ChunkingConfig, chunkText } from './chunk.js';
import type { Work } from './parse.js';

export interface CorpusCounts {
  works: number;
  sections: number;
  chunks: number;
}

/** Replaces the whole corpus in one transaction, so readers never see a partial one. */
export async function storeCorpus(
  knex: Knex,
  works: Work[],
  chunking: ChunkingConfig,
): Promise<CorpusCounts> {
  const workRows: object[] = [];
  const sectionRows: object[] = [];
  const chunkRows: object[] = [];

  for (const work of works) {
    const workId = workRows.length + 1;
    workRows.push({
      id: workId,
      title: work.title,
      kind: work.kind,
      collection: work.collection,
      gutenberg_id: work.gutenbergId,
    });
    work.sections.forEach((section, sectionIndex) => {
      const sectionId = sectionRows.length + 1;
      sectionRows.push({
        id: sectionId,
        work_id: workId,
        position: sectionIndex + 1,
        label: section.label,
        content: section.text,
      });
      chunkText(section.text, chunking).forEach((chunk, chunkIndex) => {
        chunkRows.push({
          id: chunkRows.length + 1,
          section_id: sectionId,
          position: chunkIndex + 1,
          char_start: chunk.start,
          char_end: chunk.end,
          content: chunk.content,
          word_count: chunk.wordCount,
        });
      });
    });
  }

  await knex.transaction(async (trx) => {
    await trx('works').delete();
    await trx('corpus_info').delete();
    await trx('corpus_info').insert({ chunking: JSON.stringify(chunking) });
    await trx.batchInsert('works', workRows, 500);
    await trx.batchInsert('sections', sectionRows, 500);
    await trx.batchInsert('chunks', chunkRows, 500);
    await trx.raw(`
      INSERT INTO chunk_terms (term, chunk_id, frequency)
      SELECT t.lexeme, c.id, cardinality(t.positions)
      FROM chunks c CROSS JOIN LATERAL unnest(to_tsvector('english', c.content)) t`);
  });
  return { works: workRows.length, sections: sectionRows.length, chunks: chunkRows.length };
}
