import type { Knex } from 'knex';

const TABLES = ['embeddings_voyage_4_large', 'embeddings_voyage_context_4'];

export async function up(knex: Knex): Promise<void> {
  for (const name of TABLES) {
    await knex.schema.createTable(name, (table) => {
      table.integer('chunk_id').primary().references('chunks.id').onDelete('CASCADE');
      table.specificType('embedding', 'vector(1024)').notNullable();
    });
  }
}

export async function down(knex: Knex): Promise<void> {
  for (const name of TABLES) await knex.schema.dropTable(name);
}
