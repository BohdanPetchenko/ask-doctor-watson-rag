import { Test } from '@nestjs/testing';
import { expect, it } from 'vitest';
import { AnswersService } from '../src/answers/answers.service.js';
import { AppModule } from '../src/app.module.js';
import { ENV } from '../src/config/config.module.js';
import { loadEnv } from '../src/config/env.js';
import { RetrievalEvalService } from '../src/evals/retrieval-eval.service.js';

it('builds the whole application without API keys', async () => {
  const env = loadEnv({ POSTGRES_USER: 'u', POSTGRES_PASSWORD: 'p', POSTGRES_DB: 'd' });
  const app = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(ENV)
    .useValue(env)
    .compile();
  expect(app.get(AnswersService, { strict: false })).toBeInstanceOf(AnswersService);
  expect(app.get(RetrievalEvalService, { strict: false })).toBeInstanceOf(RetrievalEvalService);
  await app.close();
});
