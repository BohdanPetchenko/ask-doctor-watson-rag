import { access, mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { Injectable } from '@nestjs/common';
import { BOOKS_DIRECTORY } from '../config/paths.js';

// Project Gutenberg asks robots to stay off www.gutenberg.org and to use a mirror. This is one of
// its own, listed at https://www.gutenberg.org/MIRRORS.ALL. The two-second pause follows
// https://www.gutenberg.org/policy/robot_access.html
const MIRROR = 'https://gutenberg.pglaf.org';
const PAUSE_MS = 2000;

/** The books as downloaded, kept as files. */
@Injectable()
export class BooksRepository {
  /** Downloads the books that are not on disk yet, one at a time. */
  async download(ids: number[]): Promise<void> {
    await mkdir(BOOKS_DIRECTORY, { recursive: true });
    let first = true;
    for (const id of ids) {
      const path = bookPath(id);
      if (await exists(path)) continue;
      if (!first) await sleep(PAUSE_MS);
      first = false;

      const url = `${MIRROR}/cache/epub/${id}/pg${id}.txt`;
      console.log(`Downloading ${url}`);
      const response = await fetch(url, { signal: AbortSignal.timeout(30_000) });
      if (!response.ok) throw new Error(`HTTP ${response.status} for ${url}`);
      // Rename last, so an interrupted run never leaves a partial file that looks complete.
      await writeFile(`${path}.tmp`, Buffer.from(await response.arrayBuffer()));
      await rename(`${path}.tmp`, path);
    }
  }

  read(id: number): Promise<string> {
    return readFile(bookPath(id), 'utf8');
  }
}

function bookPath(id: number): string {
  return join(BOOKS_DIRECTORY, `pg${id}.txt`);
}

async function exists(path: string): Promise<boolean> {
  return access(path).then(
    () => true,
    () => false,
  );
}
