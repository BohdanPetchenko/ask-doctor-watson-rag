# Doctor Watson

A RAG chatbot that answers questions about Sherlock Holmes in the voice of Doctor Watson, using only
the original stories and showing its sources. Work in progress: texts are ingested, search and answers are next.

**Stack:** React, Vite, Tailwind CSS, shadcn/ui, NestJS, Knex, PostgreSQL with pgvector, Docker Compose.

## Getting started

Requires Docker and Node.js 22.13 or newer.

```bash
cp .env.example .env
npm run ingest
npm run dev
```

Open <http://localhost:5173>. The page shows the status of the API, the database and pgvector.

## Commands

| Command                               | What it does                                                       |
| ------------------------------------- | ------------------------------------------------------------------ |
| `npm run dev`                         | Build and start everything, applying migrations                    |
| `npm run stop`                        | Stop the containers and keep the data                              |
| `npm run db:migrate`                  | Apply pending migrations                                           |
| `npm run db:rollback`                 | Roll back the last batch of migrations                             |
| `npm run db:make-migration -- <name>` | Create a migration                                                 |
| `npm run ingest`                      | Download, clean and chunk the stories, replacing the stored corpus |
| `npm run corpus:samples -- [id ...]`  | Print chunks with their metadata; random ones by default           |
| `npm test`                            | Unit tests (run `npm install` first)                               |
| `npm run lint` / `npm run typecheck`  | Static checks (run `npm install` first)                            |

## Texts

The corpus is the complete canon, 4 novels and 56 stories, taken from
[Project Gutenberg](https://www.gutenberg.org) ebooks 244, 2097, 1661, 834, 2852, 108, 3289, 2350
and 69700. `npm run ingest` downloads the nine files once, one at a time with a pause, from an
official mirror, as the [robot policy](https://www.gutenberg.org/policy/robot_access.html) asks. The
texts are not part of this repository. They are in the public domain in the United States; check the
law where you live.

Quotes and dashes are normalized to one style, and hard line breaks inside paragraphs are removed.
Otherwise the wording is unchanged.

## Notes

The backend runs in a Linux container because `onnxruntime-node`, used for local embeddings, has no
build for Intel Macs.
