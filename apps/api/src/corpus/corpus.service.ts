import { Injectable } from '@nestjs/common';
import { BooksRepository } from './books.repository.js';
import { type ChunkingConfig, chunkText, DEFAULT_CHUNKING } from './chunk.js';
import { type ChunkSample, CorpusRepository, type CorpusRows } from './corpus.repository.js';
import { BOOKS } from './manifest.js';
import { parseBook, type Work } from './parse.js';

export interface CorpusCounts {
  works: number;
  sections: number;
  chunks: number;
}

const RANDOM_SAMPLES = 3;

@Injectable()
export class CorpusService {
  constructor(
    private readonly books: BooksRepository,
    private readonly corpus: CorpusRepository,
  ) {}

  /** Downloads missing books, then cleans, chunks and stores all of them. */
  async ingest(): Promise<CorpusCounts> {
    await this.books.download(BOOKS.map((book) => book.gutenbergId));
    const works: Work[] = [];
    for (const book of BOOKS) {
      works.push(...parseBook(book, await this.books.read(book.gutenbergId)));
    }
    const rows = this.toRows(works, DEFAULT_CHUNKING);
    await this.corpus.replace(rows, DEFAULT_CHUNKING);
    return {
      works: rows.works.length,
      sections: rows.sections.length,
      chunks: rows.chunks.length,
    };
  }

  getChunking(): Promise<unknown> {
    return this.corpus.findChunking();
  }

  async getSamples(ids: number[]): Promise<{ stats: object[]; samples: ChunkSample[] }> {
    const stats = await this.corpus.findChunkStats();
    return { stats, samples: await this.corpus.findSamples(ids, RANDOM_SAMPLES) };
  }

  private toRows(works: Work[], chunking: ChunkingConfig): CorpusRows {
    const workRows: object[] = [];
    const sectionRows: object[] = [];
    const chunkRows: object[] = [];

    for (const work of works) {
      const workId = workRows.length + 1;
      workRows.push({
        id: workId,
        title: work.title,
        kind: work.kind,
        collection: work.collection,
        gutenberg_id: work.gutenbergId,
      });
      work.sections.forEach((section, sectionIndex) => {
        const sectionId = sectionRows.length + 1;
        sectionRows.push({
          id: sectionId,
          work_id: workId,
          position: sectionIndex + 1,
          label: section.label,
          content: section.text,
        });
        chunkText(section.text, chunking).forEach((chunk, chunkIndex) => {
          chunkRows.push({
            id: chunkRows.length + 1,
            section_id: sectionId,
            position: chunkIndex + 1,
            char_start: chunk.start,
            char_end: chunk.end,
            content: chunk.content,
            word_count: chunk.wordCount,
          });
        });
      });
    }
    return { works: workRows, sections: sectionRows, chunks: chunkRows };
  }
}
