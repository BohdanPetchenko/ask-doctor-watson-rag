import { runCli } from '../cli.js';
import { EmbeddingsService } from '../embeddings/embeddings.service.js';
import { SearchService } from './search.service.js';

const question = process.argv.slice(2).join(' ').trim();
if (!question) throw new Error('Usage: npm run search -- "your question"');

await runCli(async (app) => {
  await app.get(EmbeddingsService).assertFullyEmbedded();
  const results = await app.get(SearchService).search(question, 5);
  results.forEach((result, i) => {
    const source = [result.title, result.label].filter(Boolean).join(' | ');
    console.log(`\n${i + 1}. ${source} (chunk ${result.chunkId})`);
    console.log(result.content);
  });
});
