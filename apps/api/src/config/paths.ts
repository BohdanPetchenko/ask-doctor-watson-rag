import { fileURLToPath } from 'node:url';

// The same depth from src/config and from dist/config.
const fromRoot = (path: string) => fileURLToPath(new URL(`../../../../${path}`, import.meta.url));

export const BOOKS_DIRECTORY = fromRoot('data/raw');
export const MODELS_DIRECTORY = fromRoot('data/models');
export const QUESTIONS_FILE = fromRoot('evals/questions.json');
export const RUNS_DIRECTORY = fromRoot('evals/runs');
