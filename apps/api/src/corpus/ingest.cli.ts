import { runCli } from '../cli.js';
import { CorpusService } from './corpus.service.js';

await runCli(async (app) => {
  const { works, sections, chunks } = await app.get(CorpusService).ingest();
  console.log(`Stored ${works} works, ${sections} sections, ${chunks} chunks.`);
});
