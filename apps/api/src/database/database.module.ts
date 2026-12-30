import { Global, Inject, Module, type OnApplicationShutdown } from '@nestjs/common';
import type { Knex } from 'knex';
import { ENV } from '../config/config.module.js';
import type { Env } from '../config/env.js';
import { createKnex } from './knex.js';

export const KNEX = Symbol('KNEX');

@Global()
@Module({
  providers: [{ provide: KNEX, inject: [ENV], useFactory: (env: Env) => createKnex(env) }],
  exports: [KNEX],
})
export class DatabaseModule implements OnApplicationShutdown {
  constructor(@Inject(KNEX) private readonly knex: Knex) {}

  async onApplicationShutdown(): Promise<void> {
    await this.knex.destroy();
  }
}
