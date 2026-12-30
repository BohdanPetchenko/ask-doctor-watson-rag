# Doctor Watson

A RAG chatbot that answers questions about Sherlock Holmes in the voice of Doctor Watson, using only
the original stories and showing its sources. Work in progress: the project skeleton is in place.

**Stack:** React, Vite, Tailwind CSS, shadcn/ui, NestJS, Knex, PostgreSQL with pgvector, Docker Compose.

## Getting started

Requires Docker and Node.js 22.13 or newer.

```bash
cp .env.example .env
npm run dev
```

Open <http://localhost:5173>. The page shows the status of the API, the database and pgvector.

## Commands

| Command                               | What it does                                    |
| ------------------------------------- | ----------------------------------------------- |
| `npm run dev`                         | Build and start everything, applying migrations |
| `npm run stop`                        | Stop the containers and keep the data           |
| `npm run db:migrate`                  | Apply pending migrations                        |
| `npm run db:rollback`                 | Roll back the last batch of migrations          |
| `npm run db:make-migration -- <name>` | Create a migration                              |
| `npm test`                            | Unit tests (run `npm install` first)            |
| `npm run lint` / `npm run typecheck`  | Static checks (run `npm install` first)         |

The backend runs in a Linux container because `onnxruntime-node`, used for local embeddings, has no
build for Intel Macs.
