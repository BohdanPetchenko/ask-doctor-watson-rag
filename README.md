# Doctor Watson

A RAG chatbot that answers questions about Sherlock Holmes in the voice of Doctor Watson, using only
the original stories and showing its sources. Work in progress: texts are ingested, search works, answers are next.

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

| Command                                       | What it does                                                       |
| --------------------------------------------- | ------------------------------------------------------------------ |
| `npm run dev`                                 | Build and start everything, applying migrations                    |
| `npm run stop`                                | Stop the containers and keep the data                              |
| `npm run db:migrate`                          | Apply pending migrations                                           |
| `npm run db:rollback`                         | Roll back the last batch of migrations                             |
| `npm run db:make-migration -- <name>`         | Create a migration                                                 |
| `npm run ingest`                              | Download, clean and chunk the stories, replacing the stored corpus |
| `npm run corpus:samples -- [id ...]`          | Print chunks with their metadata; random ones by default           |
| `npm run embed`                               | Compute missing embeddings; run it after every ingest              |
| `npm run search -- "question"`                | Print the five closest passages                                    |
| `npm run eval:retrieval -- [--method hybrid]` | Measure search quality and compare with the previous run           |
| `npm test`                                    | Unit tests (run `npm install` first)                               |
| `npm run lint` / `npm run typecheck`          | Static checks (run `npm install` first)                            |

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

Share of the 34 answerable questions with a supporting passage in the top 5 (`hit@5`), using
`bge-small-en-v1.5` and a draft question set:

| Method               | hit@5 | MRR   |
| -------------------- | ----- | ----- |
| Vectors only         | 38%   | 0.282 |
| Keywords only (BM25) | 59%   | 0.423 |
| Hybrid               | 56%   | 0.341 |

With 34 questions, one question is 3 points, so keywords and hybrid are practically equal.

## Notes

The backend runs in a Linux container because `onnxruntime-node`, used for local embeddings, has no
build for Intel Macs.
