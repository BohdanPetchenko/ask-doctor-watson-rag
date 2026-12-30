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
- `npm run embed [-- --force]`: compute missing vectors; needed after every ingest (about 7 min)
- `npm run search -- "question"`: try the search. `npm run eval:retrieval`: hit@5 and MRR, free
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

## Search and evals

- Voyage models need `VOYAGE_API_KEY`. `npm run embed` prints a cost estimate first and the billed
  tokens after. Switch for one command: `EMBEDDING_MODEL=voyage-4-large npm run embed`. Try one story
  first with `-- --work "<title>"`. Unit tests replace `fetch`.
- `voyage-context-4` embeds a section at a time, so a section's vectors are stored all at once.
- `embeddings/models.ts` is the registry of models. A new model needs an entry there and a migration
  for its own table. `SearchService` is shared by the chat and the evals; do not fork it.
- `evals/questions.json` is the reference set, reviewed by the user. Do not change questions or
  quotes to improve a score; tell the user when one looks wrong. Any edit makes runs incomparable.
- Each item in `evidence` is one fact; `anyOf` lists verbatim quotes that state it, and any of them
  counts. A quote must fit in one chunk. The eval checks this before searching.
- `SEARCH_METHOD` is hybrid (BM25 over `chunk_terms` plus vectors, merged with RRF), keyword, rerank or
  vector. Compare with `npm run eval:retrieval -- --method <name>`.
- Tried on 2026-12-30 without a clear gain: 60-word windows, mean pooling, centred vectors, removing
  names from the query, and reranking with ms-marco-MiniLM-L-6-v2 and bge-reranker-base.
- `rerank` takes 30 candidates from vectors and 30 from BM25 and orders them with `RERANK_MODEL`. It is
  a paid call, about 13k tokens per question.
- Best so far: `voyage-context-4` with `rerank`, hit@5 30/34; vectors alone give 27/34. RRF fusion with
  BM25 helps bge but lowers both Voyage models. The references were tightened on 2026-12-30, so
  earlier runs do not compare.
- `evals/runs/` is history and is committed.

## RAG constraints

- No LangChain or similar frameworks.
- Vectors from different embedding models are stored separately.
- Model names come from configuration, not from code.
- Every quote shown to the user must appear verbatim in the retrieved passages.
