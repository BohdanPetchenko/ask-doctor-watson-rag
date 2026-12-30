import { fileURLToPath } from 'node:url';
import type { FeatureExtractionPipeline } from '@huggingface/transformers';
import type { EmbeddingProvider } from './embedding-provider.js';
import type { LocalEmbeddingModel } from './models.js';

const CACHE_DIRECTORY = fileURLToPath(new URL('../../../../data/models', import.meta.url));

/** Runs the model in this process. The files are downloaded on first use. */
export class LocalEmbeddingProvider implements EmbeddingProvider {
  readonly tokensUsed = 0;
  private extractor?: Promise<FeatureExtractionPipeline>;

  constructor(readonly model: LocalEmbeddingModel) {}

  async embedQuery(text: string): Promise<number[]> {
    const [vector] = await this.embed([this.model.queryPrefix + text]);
    if (!vector) throw new Error('The model returned no vector');
    return vector;
  }

  embedPassages(texts: string[]): Promise<number[][]> {
    return this.embed(texts);
  }

  private async embed(texts: string[]): Promise<number[][]> {
    this.extractor ??= this.load();
    const extractor = await this.extractor;
    // The BGE authors use the [CLS] vector. "mean" in some Transformers.js examples is wrong here.
    const output = await extractor(texts, { pooling: 'cls', normalize: true });
    return output.tolist() as number[][];
  }

  private async load(): Promise<FeatureExtractionPipeline> {
    // Imported lazily: the native ONNX binding does not exist for Intel Macs, where tests run.
    const { pipeline } = await import('@huggingface/transformers');
    return pipeline('feature-extraction', this.model.repository, {
      revision: this.model.revision,
      dtype: 'fp32',
      cache_dir: CACHE_DIRECTORY,
    });
  }
}
