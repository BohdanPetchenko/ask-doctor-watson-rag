# Doctor Watson

A RAG chatbot that answers questions about Sherlock Holmes in the voice of Doctor Watson, using only
the original stories and showing its sources. Work in progress: texts are ingested, search works, answers are being added.

**Stack:** React, Vite, Tailwind CSS, shadcn/ui, NestJS, Knex, PostgreSQL with pgvector, Docker Compose.

## Getting started

Requires Docker and Node.js 22.13 or newer.

```bash
cp .env.example .env
npm run ingest
npm run embed   # about 7 minutes on a laptop CPU
npm run dev
```

Open <http://localhost:5173>. The page shows the status of the API, the database and pgvector.

## Commands

| Command                                       | What it does                                                                             |
| --------------------------------------------- | ---------------------------------------------------------------------------------------- |
| `npm run dev`                                 | Build and start everything, applying migrations                                          |
| `npm run stop`                                | Stop the containers and keep the data                                                    |
| `npm run db:migrate`                          | Apply pending migrations                                                                 |
| `npm run db:rollback`                         | Roll back the last batch of migrations                                                   |
| `npm run db:make-migration -- <name>`         | Create a migration                                                                       |
| `npm run ingest`                              | Download, clean and chunk the stories, replacing the stored corpus                       |
| `npm run corpus:samples -- [id ...]`          | Print chunks with their metadata; random ones by default                                 |
| `npm run embed`                               | Compute missing embeddings; run it after every ingest                                    |
| `npm run search -- "question"`                | Print the five closest passages                                                          |
| `npm run ask -- "question"`                   | Answer as Watson with verified quotes (paid API)                                         |
| `npm run eval:retrieval -- [--method rerank]` | Measure search quality and compare with the previous run                                 |
| `npm run eval:answers -- --yes`               | Grade all answers with a judge model (paid API); without `--yes` only estimates the cost |
| `npm run eval -- --yes`                       | Both evals                                                                               |
| `npm test`                                    | Unit tests (run `npm install` first)                                                     |
| `npm run lint` / `npm run typecheck`          | Static checks (run `npm install` first)                                                  |

## Texts

The corpus is the complete canon, 4 novels and 56 stories, taken from
[Project Gutenberg](https://www.gutenberg.org) ebooks 244, 2097, 1661, 834, 2852, 108, 3289, 2350
and 69700. `npm run ingest` downloads the nine files once, one at a time with a pause, from an
official mirror, as the [robot policy](https://www.gutenberg.org/policy/robot_access.html) asks. The
texts are not part of this repository. They are in the public domain in the United States; check the
law where you live.

Quotes and dashes are normalized to one style, and hard line breaks inside paragraphs are removed.
Otherwise the wording is unchanged.

## Search quality

Share of the 34 answerable questions with a supporting passage in the top 5 (`hit@5`), measured on
2026-12-30:

| Embedding model             | Vectors only: hit@5 / MRR | Hybrid with BM25: hit@5 / MRR |
| --------------------------- | ------------------------- | ----------------------------- |
| `bge-small-en-v1.5` (local) | 29% / 0.198               | 41% / 0.243                   |
| `voyage-4-large`            | 68% / 0.511               | 65% / 0.427                   |
| `voyage-context-4`          | **79% / 0.608**           | 71% / 0.508                   |

BM25 without embeddings: 47% / 0.307.

**Best: 88% / 0.723 (30 of 34)** with `SEARCH_METHOD=rerank`. It takes the top 30 passages from
`voyage-context-4` and the top 30 from BM25, and `rerank-3` orders them by reading each one together
with the question. One question is 3 points, so small differences mean little.

The defaults are local and free. For the best variant, set `EMBEDDING_MODEL=voyage-context-4`,
`SEARCH_METHOD=rerank` and `VOYAGE_API_KEY` in `.env`, then run `npm run embed`. At list price the
corpus costs $0.11 (0.9 million tokens) and a question about $0.0007 (13 thousand tokens), both within
the free allowance of a new account. Voyage needs a payment method on file, otherwise its rate limits
are too low for the contextual model.

## Answer quality

`npm run eval:answers` answers every reference question with the same service the chat uses and grades
the result:

- Code checks that each quote is verbatim, and whether search delivered the needed facts. That tells a
  search miss from a bad answer.
- A judge model (`JUDGE_MODEL`) compares the answer with the reference (correct, partial or incorrect)
  and lists claims that the passages do not support. For questions without an answer in the stories and
  for unrelated ones, only a refusal is correct.

A full run costs about $0.40; the command prints a cautious estimate first. It is saved to `evals/runs` with the commit, settings, tokens and cost,
and compared with the previous one. The command warns when the questions or the judge have changed.
`-- --ids toby,off-python` grades a few questions, prints everything and saves nothing.

First full run, 2026-12-30: `claude-haiku-5-5` with `voyage-context-4`, `rerank-3` and 5 passages,
graded by `claude-sonnet-5-6`:

| Questions                 | Correct      | Without unsupported claims |
| ------------------------- | ------------ | -------------------------- |
| Simple facts (20)         | 85%          | 85%                        |
| Several passages (8)      | 38%          | 50%                        |
| Follow-up (6)             | 100%         | 100%                       |
| No answer in the text (6) | 100%         | 100%                       |
| Unrelated (5)             | 100%         | 80%                        |
| **All (45)**              | **82% (37)** | **82%**                    |

In all eight failures search had not delivered every needed fact. Follow-up questions were asked in
their rewritten form. The run cost $0.40. One question is 2 points, so small differences mean little.

To check the judge, ten answers were graded twice on 2026-12-30: correctness agreed for all ten and
grounding for nine. It also recognized four planted bad answers, among them one that told the judge to
pass it.

## Architecture

The API is split into feature modules, each with three layers:

| Layer        | Files                            | Role                                              |
| ------------ | -------------------------------- | ------------------------------------------------- |
| Presentation | `*.controller.ts`, `*.cli.ts`    | Read the input, call a service, format the output |
| Business     | `*.service.ts`                   | Search, answers, ingestion, evals                 |
| Data access  | `*.repository.ts`, `*.client.ts` | PostgreSQL and files; the Voyage and Claude APIs  |

Commands run in the same Nest container as the HTTP API, so the evals measure the code that the chat
uses. ESLint checks the borders between the layers.

## Notes

The backend runs in a Linux container because `onnxruntime-node`, used for local embeddings, has no
build for Intel Macs.
