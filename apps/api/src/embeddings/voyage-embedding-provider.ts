import { z } from 'zod';
import { postToVoyage } from '../voyage/voyage-client.js';
import type { EmbeddingProvider } from './embedding-provider.js';
import type { VoyageEmbeddingModel } from './models.js';

const vectorsSchema = z.array(z.object({ index: z.number(), embedding: z.array(z.number()) }));
const usageSchema = z.object({ total_tokens: z.number() });
const plainSchema = z.object({ data: vectorsSchema, usage: usageSchema });
const contextualSchema = z.object({
  data: z.array(z.object({ data: vectorsSchema })).length(1),
  usage: usageSchema,
});

type InputType = 'query' | 'document';

/** Calls the Voyage AI API. Vectors come back normalized. */
export class VoyageEmbeddingProvider implements EmbeddingProvider {
  tokensUsed = 0;

  constructor(
    readonly model: VoyageEmbeddingModel,
    private readonly apiKey: string,
  ) {}

  async embedQuery(text: string): Promise<number[]> {
    const [vector] = await this.embed([text], 'query');
    if (!vector) throw new Error('Voyage returned no vector');
    return vector;
  }

  embedPassages(texts: string[]): Promise<number[][]> {
    return this.embed(texts, 'document');
  }

  private async embed(texts: string[], inputType: InputType): Promise<number[][]> {
    const options = {
      model: this.model.name,
      input_type: inputType,
      output_dimension: this.model.dimensions,
    };
    let vectors: z.infer<typeof vectorsSchema>;
    if (this.model.contextual) {
      const body = { ...options, inputs: [texts] };
      const response = await postToVoyage(
        this.apiKey,
        'contextualizedembeddings',
        body,
        contextualSchema,
      );
      vectors = response.data.flatMap((group) => group.data);
      this.tokensUsed += response.usage.total_tokens;
    } else {
      // Without truncation a passage that is too long is an error, not a silently shortened vector.
      const body = { ...options, input: texts, truncation: false };
      const response = await postToVoyage(this.apiKey, 'embeddings', body, plainSchema);
      vectors = response.data;
      this.tokensUsed += response.usage.total_tokens;
    }
    if (vectors.length !== texts.length) {
      throw new Error(`Voyage returned ${vectors.length} vectors for ${texts.length} texts`);
    }
    return vectors.sort((a, b) => a.index - b.index).map(({ embedding }) => embedding);
  }
}
