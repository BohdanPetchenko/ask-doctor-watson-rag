import { parseArgs } from 'node:util';
import { runCli } from '../cli.js';
import { estimateTokens } from './batches.js';
import { EmbeddingsService } from './embeddings.service.js';

// Usage: npm run embed [-- --force] [-- --work "The Speckled Band"]
const { values } = parseArgs({
  options: { force: { type: 'boolean', default: false }, work: { type: 'string' } },
});

await runCli(async (app) => {
  const embeddings = app.get(EmbeddingsService);
  const { model } = embeddings;
  const dollars = (tokens: number) =>
    model.provider === 'voyage'
      ? `$${((tokens / 1_000_000) * model.pricePerMillionTokens).toFixed(4)} at list price`
      : 'free';

  try {
    if (values.force) await embeddings.deleteVectors();
    const chunks = await embeddings.findChunksToEmbed(values.work);
    const estimate = estimateTokens(chunks);
    const name = model.provider === 'voyage' ? model.name : model.repository;
    console.log(
      `${name}: ${chunks.length} chunks to embed, about ${estimate} tokens (${dollars(estimate)}).`,
    );

    const startedAt = Date.now();
    let lastReport = startedAt;
    await embeddings.embedChunks(chunks, (done) => {
      if (Date.now() - lastReport < 15_000 && done < chunks.length) return;
      lastReport = Date.now();
      console.log(`${done} of ${chunks.length} chunks`);
    });
    const seconds = Math.round((Date.now() - startedAt) / 1000);
    console.log(`Embedded ${chunks.length} chunks in ${seconds} s.`);
  } finally {
    // Reported after a failure too: finished requests are billed anyway.
    const { tokensUsed } = embeddings;
    if (tokensUsed) console.log(`Billed ${tokensUsed} tokens (${dollars(tokensUsed)}).`);
  }
});
