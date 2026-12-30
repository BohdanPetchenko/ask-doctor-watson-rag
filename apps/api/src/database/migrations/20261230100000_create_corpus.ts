import type { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  await knex.schema.createTable('works', (table) => {
    table.specificType('id', 'integer').primary();
    table.text('title').notNullable().unique();
    table.text('kind').notNullable().checkIn(['novel', 'story']);
    table.text('collection');
    table.integer('gutenberg_id').notNullable();
  });

  await knex.schema.createTable('sections', (table) => {
    table.specificType('id', 'integer').primary();
    table.integer('work_id').notNullable().references('works.id').onDelete('CASCADE');
    table.integer('position').notNullable();
    table.text('label');
    table.text('content').notNullable();
    table.unique(['work_id', 'position']);
  });

  await knex.schema.createTable('chunks', (table) => {
    table.specificType('id', 'integer').primary();
    table.integer('section_id').notNullable().references('sections.id').onDelete('CASCADE');
    table.integer('position').notNullable();
    // Offsets into sections.content
    table.integer('char_start').notNullable();
    table.integer('char_end').notNullable();
    table.text('content').notNullable();
    table.integer('word_count').notNullable();
    table.unique(['section_id', 'position']);
  });
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.dropTable('chunks');
  await knex.schema.dropTable('sections');
  await knex.schema.dropTable('works');
}
