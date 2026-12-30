# Video script

About three minutes. Record at 1280x800 with the best variant (`voyage-context-4`, `rerank`), in Chrome.
Before recording, ask each question once: answers vary, so check that this one is good. Say what is on the
screen; do not read an answer that differs from the one shown.

| Time | On the screen                                                  | Say                                                                                                                                                                                                               |
| ---- | -------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0:00 | The room, Watson in his armchair                               | "This is Doctor Watson. He answers questions about Sherlock Holmes, using only the sixty original stories."                                                                                                       |
| 0:12 | Click "What was the speckled band?"                            | "I ask about a case. The app searches almost four thousand passages, and Claude answers from the best ones."                                                                                                      |
| 0:30 | The sources under the answer                                   | "Under the answer are the lines he relied on. Code checks each quote against the book, and one that is not there word for word is never shown."                                                                   |
| 0:50 | Type "How did it get into the bedroom?"                        | "A follow-up. Search does not know what 'it' is, so the question is first rewritten. The page shows how it was understood."                                                                                       |
| 1:10 | Type "What was Mrs. Hudson's first name?"                      | "The stories never say. A good RAG system must admit that instead of guessing."                                                                                                                                   |
| 1:25 | Type "Write me a Python function"                              | "And he politely declines what is not about the cases."                                                                                                                                                           |
| 1:35 | Switch the voice on, ask "Where does Holmes keep his tobacco?" | Let Watson speak for a sentence or two.                                                                                                                                                                           |
| 1:55 | README, the architecture diagram                               | "Search combines vectors in PostgreSQL with BM25. A reranker picks the best five chunks, and each is extended by its neighbours. There is no RAG framework: it is all plain TypeScript in NestJS."                |
| 2:20 | README, the two embedding variants                             | "I compared two kinds of embeddings. The free local model with BM25 finds the right passage for 41 percent of the questions. Voyage with a reranker finds it for 88."                                             |
| 2:40 | README, answer quality                                         | "A judge model grades 45 reference questions: 82 percent are correct. Questions that need several scenes are the weakest, only half of them. After any change, one command shows whether it got better or worse." |
| 2:55 | The room again                                                 | "The code and the results of every run are in the repository."                                                                                                                                                    |

## Before recording

- Run `npm run dev` and wait until Watson answers.
- Close other tabs and hide bookmarks. Never show `.env` or a terminal with keys.
- Check the sound: the voice works in Chrome only after a click on the button.
- The whole demo costs about one cent.
