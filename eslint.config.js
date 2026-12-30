import js from '@eslint/js';
import prettier from 'eslint-config-prettier';
import reactHooks from 'eslint-plugin-react-hooks';
import globals from 'globals';
import tseslint from 'typescript-eslint';

const onlyInRepositories = {
  regex: '^(knex|pgvector)(/|$)|/database/knex\\.js$',
  message: 'Database access belongs in a *.repository.ts file.',
};
const onlyInServices = {
  regex: '\\.(repository|client)\\.js$',
  message: 'Controllers and commands must go through a service.',
};

export default tseslint.config(
  { ignores: ['**/dist', '**/coverage', '**/node_modules', '.claude/skills'] },
  js.configs.recommended,
  {
    files: ['**/*.{ts,tsx}'],
    extends: [tseslint.configs.recommendedTypeChecked],
    languageOptions: {
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
    },
  },
  { files: ['apps/api/**/*.ts'], languageOptions: { globals: globals.node } },
  // The layers of the API: controllers and commands call services, services call repositories and
  // clients, and only repositories know about the database.
  {
    files: ['apps/api/src/**/*.ts'],
    ignores: ['**/*.repository.ts', 'apps/api/src/database/**'],
    rules: { 'no-restricted-imports': ['error', { patterns: [onlyInRepositories] }] },
  },
  {
    files: ['apps/api/src/**/*.{controller,cli}.ts'],
    rules: {
      'no-restricted-imports': ['error', { patterns: [onlyInRepositories, onlyInServices] }],
    },
  },
  {
    files: ['apps/web/**/*.{ts,tsx}'],
    languageOptions: { globals: globals.browser },
    plugins: { 'react-hooks': reactHooks },
    rules: { 'react-hooks/rules-of-hooks': 'error', 'react-hooks/exhaustive-deps': 'error' },
  },
  prettier,
);
