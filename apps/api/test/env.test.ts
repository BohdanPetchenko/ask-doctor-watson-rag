import { describe, expect, it } from 'vitest';
import { loadEnv } from '../src/config/env.js';

const valid = { POSTGRES_USER: 'u', POSTGRES_PASSWORD: 'secret', POSTGRES_DB: 'd' };

describe('loadEnv', () => {
  it('applies defaults and treats an empty API key as not set', () => {
    const env = loadEnv({ ...valid, ANTHROPIC_API_KEY: '' });
    expect(env).toMatchObject({ PORT: 3000, POSTGRES_HOST: 'localhost', POSTGRES_PORT: 5432 });
    expect(env.ANTHROPIC_API_KEY).toBeUndefined();
  });

  it('names invalid variables without printing their values', () => {
    const load = () => loadEnv({ ...valid, POSTGRES_USER: undefined, POSTGRES_PORT: 'oops' });
    expect(load).toThrow('Invalid or missing environment variables: POSTGRES_PORT, POSTGRES_USER');
  });
});
