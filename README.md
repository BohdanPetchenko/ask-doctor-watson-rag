# Doctor Watson

A RAG chatbot that answers questions about Sherlock Holmes in the voice of Doctor Watson. It uses only
the 60 original stories, shows the lines it relied on, and says so when the stories do not have the
answer. A portfolio project that runs locally.

![Doctor Watson says where Holmes keeps his tobacco, shows the quote, then answers a follow-up about his cigars](docs/demo.gif)

_A recording of the running app with real answers. Only the waiting is shortened: it took 3 to 8 seconds._

- **Quotes are checked by code.** A quote that is not in the text word for word is never shown.
- **Quality is measured.** 45 reference questions, a retrieval eval and an LLM judge, one command each.
- **No RAG framework.** Chunking, hybrid search, reranking and prompts are plain TypeScript.
- **Two kinds of embeddings**, a free local model and Voyage AI, switched by one setting and
  [compared below](#two-embedding-variants).

**Stack:** React, Vite, Tailwind CSS, shadcn/ui, NestJS, Knex, PostgreSQL with pgvector, Docker Compose,
Claude and Voyage AI.

## Getting started

Requires Docker and Node.js 22.13 or newer. The first start downloads the images, the texts and a
130 MB embedding model.

```bash
cp .env.example .env    # then add ANTHROPIC_API_KEY
npm run ingest
npm run embed           # about 7 minutes on a laptop CPU
npm run dev
```

Open <http://localhost:5173> and ask Watson a question. An answer costs about $0.001. Set a spend limit in
the Claude Console before you start. Without a key everything works except the answers; try
`npm run search -- "What did Hugh Boone do for a living?"`.

> **The defaults are free, not the best.** Local search finds the right passage for 41% of the questions, the
> Voyage variant for 88%. Local search misses the tobacco in the recording, for example. The recording and the answer
> quality below use Voyage.

For the best variant, set these in `.env` and run `npm run embed` and `npm run dev` again:

```bash
EMBEDDING_MODEL=voyage-context-4
SEARCH_METHOD=rerank
VOYAGE_API_KEY=...
```

Voyage needs a payment method on file, otherwise its rate limits are too low for this model.

## Architecture

```mermaid
flowchart TB
  subgraph prepare["Once: npm run ingest, npm run embed"]
    direction LR
    G[Project<br/>Gutenberg] --> P[Clean and split:<br/>60 works, 116 sections] --> K[3,878 chunks,<br/>up to 220 words] --> V[Embeddings:<br/>local or Voyage]
  end
  DB[(PostgreSQL + pgvector:<br/>texts, terms, vectors)]
  subgraph find["Every question, 1: find"]
    direction LR
    R[Rewrite a follow-up:<br/>Claude Haiku] --> S[Search:<br/>vectors and BM25] --> X[Merge with RRF or<br/>rerank with Voyage] --> N[Top 5 chunks, with<br/>2 neighbours each side]
  end
  subgraph tell["Every question, 2: answer"]
    direction LR
    A[Answer and quotes<br/>as JSON: Claude Haiku] --> Q{Quote is in<br/>its passage?}
    Q -->|yes| D[Shown as a source]
    Q -->|no| H[Hidden]
  end
  prepare --> DB --> find --> tell
```

The decisions that matter most:

- **Small chunks to search, larger passages to read.** A small chunk is easier to match, but the fact is often
  in the next paragraph, so every chunk found is extended by its neighbours.
- **Quotes as JSON, not Claude's Citations.** With Citations the model pasted passages into the answer.
  Asking for quotes separately keeps the answer in Watson's own words, and code checks them.
- **No vector index.** An exact scan of a few thousand vectors is fast and misses nothing.
- **One table per embedding model.** Vectors of different models cannot be compared.
- **The evals call the same services as the chat**, so they measure what the reader gets.

The API is split into feature modules, each with three layers. ESLint checks the borders between them:

| Layer        | Files                            | Role                                              |
| ------------ | -------------------------------- | ------------------------------------------------- |
| Presentation | `*.controller.ts`, `*.cli.ts`    | Read the input, call a service, format the output |
| Business     | `*.service.ts`                   | Search, answers, ingestion, evals                 |
| Data access  | `*.repository.ts`, `*.client.ts` | PostgreSQL and files; the Voyage and Claude APIs  |

The backend runs in a Linux container because `onnxruntime-node`, used for local embeddings, has no
build for Intel Macs.

## Two embedding variants

|                               | Local: `bge-small-en-v1.5`   | Voyage AI: `voyage-context-4`                    |
| ----------------------------- | ---------------------------- | ------------------------------------------------ |
| Vectors only, hit@5 / MRR     | 29% / 0.198                  | **79% / 0.608**                                  |
| Hybrid with BM25, hit@5 / MRR | 41% / 0.243                  | 71% / 0.508                                      |
| Reranked by `rerank-3`        | not measured                 | **88% / 0.723**                                  |
| Dimensions                    | 384                          | 1024                                             |
| Embedding the corpus          | free, about 7 minutes on CPU | $0.11 at list price, up to 2 minutes             |
| One question                  | free                         | about $0.0007 with reranking                     |
| Where the text goes           | stays on the computer        | the stories and the questions are sent to Voyage |

`hit@5` is the share of the 34 answerable questions with a supporting passage in the top 5. Measured on
2026-12-30. For reference, BM25 without embeddings gives 47% / 0.307 and `voyage-4-large` 68% / 0.511.

- **Why Voyage wins.** Most of the gain comes from a stronger model: `voyage-4-large`, which also sees one chunk
  at a time, already reaches 68%. The rest comes from context: `voyage-context-4` encodes a chunk
  together with the others of its story or chapter, so a paragraph that says only "he" can still be found
  by name.
- **BM25 helps the weak model and hurts the strong one.** Fusion gives both rankings an equal say. The
  reranker reads each candidate with the question instead, so it can take the best of both.
- **When to choose local:** no key, no cost, nothing leaves the computer. It is enough to try the project,
  not enough for reliable answers.

One question is 3 points, so small differences mean little.

## Answer quality

`npm run eval:answers` answers all 45 reference questions with the service the chat uses. Code checks that each
quote is verbatim and whether search delivered the needed facts, which tells a search miss from a bad
answer. A judge, `claude-sonnet-5-6`, then compares the answer with the reference and lists claims that
the passages do not support. Where the stories have no answer, only a refusal is correct.

The current version, 2026-12-30, with `claude-haiku-5-5`, `voyage-context-4` and `rerank-3`:

| Questions                 | Correct      | Grounded     |
| ------------------------- | ------------ | ------------ |
| Simple facts (20)         | 85%          | 75%          |
| Several passages (8)      | 50%          | 88%          |
| Follow-up (6)             | 83%          | 83%          |
| No answer in the text (6) | 100%         | 83%          |
| Unrelated (5)             | 100%         | 100%         |
| **All (45)**              | **82% (37)** | **82% (37)** |

"Grounded" means without a single unsupported claim, even about a detail nobody asked for. Of the quotes
the model wrote, 98% were verbatim; the others were hidden.

Earlier full runs, with the same questions and judge:

| Version                                                    | Correct  | Grounded |
| ---------------------------------------------------------- | -------- | -------- |
| 5 chunks as passages                                       | 82% (37) | 82% (37) |
| Each chunk with two neighbours on each side                | 87% (39) | 82% (37) |
| Current: English only, follow-ups rewritten as in the chat | 82% (37) | 82% (37) |

Answers vary from run to run and each version was run once, so a difference of two questions proves
little: read the result as "a little over 80%". Neighbours stay because they bring all needed facts to
the model for 28 of 34 questions instead of 24.

A full run costs about $0.80; the command prints an estimate first. Runs are saved to `evals/runs` with the
commit, settings, tokens and cost and compared with the previous one. The command warns when the
questions or the judge have changed. `-- --ids toby,off-python` grades a few questions and saves nothing.

To check the judge, ten answers were graded twice: correctness agreed for all ten and grounding for
nine. It also recognized four planted bad answers, among them one that told the judge to pass it.

## Chat

`POST /api/chat` takes a question with up to six earlier messages and replies with server-sent events:

1. `rewritten`: a follow-up such as "What did he do for a living?" is first rewritten by Claude into a
   question that search can understand. The page shows how it was understood.
2. `delta`: the answer, piece by piece.
3. `done`: the final answer with its quotes, each one checked against the text. Or `error`.

- The browser keeps the conversation and the server stores nothing, so a reload starts a new one.
- Claude answers from the rewritten question and the passages. It does not see the earlier messages, so
  it cannot use its own previous answer as a source.
- The answer appears before its quotes are checked. When none of them passes, the page says so.
- Closing the page or starting a new conversation stops the request to Claude.
- Most of the waiting is Claude thinking: the first words took from 2 to 10 seconds in our checks.
  `ANSWER_EFFORT=low` should shorten that, but the quality below was measured with `medium`.

Watson can read his answers aloud. The voice is off by default and uses the speech synthesis of the
browser. In Chrome it is "Google UK English Male", which **sends the text of the answer to Google**; other
browsers use a voice of the computer.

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

## Limitations

- **Watson can be wrong.** In the last run 8 of 45 answers were incomplete or incorrect. A quote proves
  that the line exists, not that the answer reads it correctly. Haiku sometimes mixes up people and places
  when it retells a passage: it once set the wax bust of Holmes in the wrong house.
- **Questions that need several scenes are the weakest**, 50% correct. All passages come from one search.
- **Stories told by Holmes or by nobody** confuse the voice: Watson may claim to have been there.
- **Follow-ups can be misread.** The page shows how a question was understood, so this is visible.
- **The reference set is small** and prompts and settings were chosen on the same questions, so expect a
  little less on new ones.
- **Only English**, by design. Questions in other languages are declined.
- **Local use only.** There are no accounts. The API answers only pages of this computer and takes 20
  questions a minute. The containers run development servers. Do not put it on the internet as it is.

## Video

[docs/video-script.md](docs/video-script.md) is the script of a three-minute demo.

## License

[MIT](LICENSE) for the code of this project. The skills in `.claude/skills` belong to their authors and keep
their own licenses. The stories are not included, see [Texts](#texts).
