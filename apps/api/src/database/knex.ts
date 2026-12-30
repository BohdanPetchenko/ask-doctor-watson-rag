import { fileURLToPath } from 'node:url';
import knex, { type Knex } from 'knex';
import type { Env } from '../config/env.js';

/** Shared by the Nest app and by command-line scripts. The caller must call `destroy()`. */
export function createKnex(env: Env): Knex {
  return knex({
    client: 'pg',
    connection: {
      host: env.POSTGRES_HOST,
      port: env.POSTGRES_PORT,
      user: env.POSTGRES_USER,
      password: env.POSTGRES_PASSWORD,
      database: env.POSTGRES_DB,
    },
    pool: { min: 0, max: 10 },
    acquireConnectionTimeout: 5000,
    migrations: {
      directory: fileURLToPath(new URL('./migrations', import.meta.url)),
      extension: 'ts',
      loadExtensions: ['.ts'],
    },
  });
}
