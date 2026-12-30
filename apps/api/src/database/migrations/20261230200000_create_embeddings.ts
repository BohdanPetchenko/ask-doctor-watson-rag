import type { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  await knex.schema.createTable('embeddings_bge_small_en_v1_5', (table) => {
    table.integer('chunk_id').primary().references('chunks.id').onDelete('CASCADE');
    table.specificType('embedding', 'vector(384)').notNullable();
  });

  // One row: the settings the stored corpus was built with, so that evals report the real ones.
  await knex.schema.createTable('corpus_info', (table) => {
    table.jsonb('chunking').notNullable();
    table.timestamp('ingested_at').notNullable().defaultTo(knex.fn.now());
  });
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.dropTable('corpus_info');
  await knex.schema.dropTable('embeddings_bge_small_en_v1_5');
}
