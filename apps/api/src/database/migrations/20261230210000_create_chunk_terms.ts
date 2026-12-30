import type { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  // Inverted index for BM25: how often each stemmed word occurs in each chunk.
  await knex.schema.createTable('chunk_terms', (table) => {
    table.text('term').notNullable();
    table.integer('chunk_id').notNullable().references('chunks.id').onDelete('CASCADE');
    table.integer('frequency').notNullable();
    table.primary(['term', 'chunk_id']);
    table.index('chunk_id');
  });
  await knex.raw(`
    INSERT INTO chunk_terms (term, chunk_id, frequency)
    SELECT t.lexeme, c.id, cardinality(t.positions)
    FROM chunks c CROSS JOIN LATERAL unnest(to_tsvector('english', c.content)) t`);
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.dropTable('chunk_terms');
}
