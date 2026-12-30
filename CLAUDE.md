# Doctor Watson

RAG chatbot over the Sherlock Holmes stories; a portfolio project. `PROMPT.md` is the full
specification (in Russian): read it before starting a stage.

## Working agreement

- Work stage by stage (see "Этапы" in `PROMPT.md`). Explain the plan and wait for the user's
  approval before a stage. Afterwards show how to verify the result, then stop.
- Talk to the user in Russian. Code, comments, UI and README are in English.
- The user knows React well and NestJS at middle+ level: skip the basics. Explain RAG decisions in
  detail: what was chosen, the alternatives, and why.
- Check library and API documentation in official sources instead of relying on memory.

## Cost and secrets

- Budget: at most $10 on paid APIs for the whole project. Estimate the cost from current prices
  before the first paid run. Run the full eval set only after the user confirms.
- Unit tests must never call paid APIs.
- The user fills in `.env`. Never print or commit it. Add new variables to `.env.example`,
  `compose.yaml` and `apps/api/src/config/env.ts`.

## Commands

- `npm run dev`: build and start db, migrations, API (:3000) and web (:5173)
- `npm run stop`: stop the containers. `docker compose down -v` also deletes the database.
- `npm run db:migrate`, `npm run db:rollback`, `npm run db:make-migration -- <name>`
- `npm run ingest`: rebuild the corpus. `npm run corpus:samples -- [id ...]`: print chunks
- `npm test`, `npm run lint`, `npm run typecheck`, `npm run format`: run on the host, after
  `npm install`

## Architecture

- npm workspaces: `apps/api` (NestJS, ESM: relative imports end in `.js`) and `apps/web` (React,
  Vite). Vite proxies `/api` to the API.
- UI is built from shadcn/ui (`base-nova` style on Base UI, Tailwind CSS 4). Look for an existing
  component first and add it from `apps/web` with `npx shadcn@latest add <name>`. Use theme tokens
  (`text-muted-foreground`), not raw colors. Import through the `@/` alias.
- Anything that loads the embedding model must run in Docker: `onnxruntime-node` has no Intel Mac
  build, and it needs glibc, so do not switch the image to Alpine.
- Compose mounts only the `src` folders. Changes to dependencies or config files need a rebuild
  (`npm run dev`).
- Database access goes through Knex: inject `KNEX` in Nest, call `createKnex` in scripts. For vector
  search use `pgvector/knex`; use `knex.raw` when a query is clearer as SQL.
- Never edit a migration that has been committed; add a new one.
- TypeScript stays on 6.0 until Nest CLI and typescript-eslint support 7.

## Corpus

- Pipeline in `apps/api/src/corpus`: download, `clean.ts`, `parse.ts` (works and sections, checked
  against the counts in `manifest.ts`), `chunk.ts`, `store.ts`.
- `chunks.content` is exactly `sections.content.slice(char_start, char_end)`. Keep it that way: quote
  checks rely on it, and eval references should point to text, not to chunk ids, because ids change
  on every re-chunking.
- Stored text uses straight quotes and em dashes. Normalize any text before comparing it.
- Download only from the Gutenberg mirror, with the pause; never from www.gutenberg.org.

## RAG constraints

- No LangChain or similar frameworks.
- Vectors from different embedding models are stored separately.
- Model names come from configuration, not from code.
- Every quote shown to the user must appear verbatim in the retrieved passages.
