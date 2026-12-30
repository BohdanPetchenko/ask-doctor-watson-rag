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
- `npm run eval:answers -- --ids <id,...>`: grade some questions (about $0.01-0.02 each, not saved). With
  `-- --yes` all 45 (about $0.80): ask the user first. `npm run eval -- --yes` runs both evals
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
- The API has three layers inside feature modules (`health`, `corpus`, `embeddings`, `search`,
  `answers`, `chat`, `evals`, and the API clients in `voyage` and `claude`): `*.controller.ts` and `*.cli.ts` handle input and output, `*.service.ts` hold the
  logic, `*.repository.ts` (database, files) and `*.client.ts` (Voyage, Claude) reach the outside. Calls
  go down only. ESLint rejects Knex outside repositories and repositories in controllers or commands.
- Pure functions (`chunk.ts`, `fuse-rankings.ts`, `retrieval-metrics.ts`) stay plain, without DI.
- Commands use `runCli` from `cli.ts`, which starts the Nest container. They run from `dist`
  (`nest build && node dist/...`), because `tsx` does not emit the metadata that injection needs.
- API keys are checked on first use, not at startup, so the app starts without them.
- Database access goes through Knex: inject `KNEX` into a repository. For vector
  search use `pgvector/knex`; use `knex.raw` when a query is clearer as SQL.
- Never edit a migration that has been committed; add a new one.
- TypeScript stays on 6.0 until Nest CLI and typescript-eslint support 7.

## Corpus

- Pipeline in `apps/api/src/corpus`: download, `clean.ts`, `parse.ts` (works and sections, checked
  against the counts in `manifest.ts`), `chunk.ts`. `corpus.service.ts` runs it.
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

## Answers

- `answers/answers.service.ts` asks for JSON with the answer and its quotes, then checks that every quote
  is in the passage it names; others are hidden and counted. No quotes means a refusal or an
  ungrounded answer.
- Claude's Citations were tried first (2026-12-30): the model then pasted passages into the answer (14
  words in a row on average, against 4.5 with JSON), whatever the prompt said.
- `npm run ask -- --ids toby,off-python` runs questions from the eval set and prints the reference
  answers. It is paid, so use a few ids while working on the prompt.
- Chapter titles are not sent to Claude: "Reminiscences of John Watson" made Watson claim the murderer's
  words as his own.
- `ANSWER_PASSAGES` is 5 and `ANSWER_NEIGHBOURS` is 2: found chunks are extended by two on each side and
  merged (`search/merge-passages.ts`). All facts then reach Claude for 28 of 34 questions, against 24
  without neighbours and 26 with 20 chunks. A passage is still an exact slice of its section.
- Prices in `claude/pricing.ts` are copied from the pricing page. Update them with the model.

## Chat

- `POST /api/chat` streams `ChatEvent`s (`chat/chat.service.ts`, mirrored in `apps/web/src/chat/chat-api.ts`)
  as server-sent events. All of an event is in `data`. Once the stream has started, errors are events too.
- `answer` must stay the first field of the reply schema: `readPartialAnswer` shows it while the quotes
  are still being written.
- `http/local-only.ts` answers only pages of this computer (`Host` and `Origin`), and only JSON bodies are read:
  otherwise any website could spend money through a form. The chat takes 20 questions a minute. Keep all three.
- History lives in the browser. `QuestionRewriterService` turns a follow-up into a standalone question, and
  only that goes to search and to Claude. The evals use the same service; `standalone` in the reference
  set is for the judge and `eval:retrieval`.
- Questions and answers are in English only. `latin-script.ts` turns away other scripts without a paid
  request; the answer prompt declines languages such as French. The rewriter must not translate.
- Throw `UserFacingError` when the message helps the user. Any other error is logged and hidden.
- `rewrite-prompt.ts`: a person with two names keeps both ("Hugh Boone" is not searched for as
  "Neville St. Clair" alone). Checked on 2026-12-30 with the 6 follow-ups and 11 other examples.

## Interface

- The look: Watson sits in the Baker Street room (`apps/web/src/room`, plain SVG) and says the answer. Product
  facts are in `apps/web/PRODUCT.md`. There is one theme, in `index.css`; the room has its own fixed colors.
- `chat/speech.ts` decides how much of the answer is said and how the mouth moves, one step every 80 ms.
  `use-speech.ts` runs it. The text on the screen is what has been said, not what has arrived.
- The voice (`voice.ts`, `use-voice.ts`) is the speech synthesis of the browser: free and off by default. The
  user chose Google UK English Male, which only Chrome has: it sends the answer to Google and does not report its
  words, so the text follows the time. Other browsers use a British voice of the computer. It reads by
  sentences; if it fails, the text goes on alone. The browser of the Claude app cannot speak: check in Chrome.
- `room.css` does the slow movements by the mood (`idle`, `thinking`, `speaking`). With reduced motion nothing
  moves and the text appears as it arrives; most chat tests run this way.
- `wide:` is the layout with the conversation beside Watson; without it the conversation is under him.

## Judge

- `evals/judge-prompt.ts` and `JUDGE_MODEL` are frozen: any change makes runs incomparable and needs a new
  baseline. `correct` means that everything asked is answered; extra details of the reference are
  optional.
- Current version, 2026-12-30: 37 of 45 correct, 37 without unsupported claims. An earlier run gave 39, so
  a difference of two questions is within the noise. The goal is 36. Update README when a new run is saved.
- Low `factsInPassages` points at search, otherwise look at the answer prompt.
- Known weakness of the answers: Haiku mixes up people and places when it retells a passage, for example
  Stangerson's death told as Drebber's.

## RAG constraints

- No LangChain or similar frameworks.
- Vectors from different embedding models are stored separately.
- Model names come from configuration, not from code.
- Every quote shown to the user must appear verbatim in the retrieved passages.
