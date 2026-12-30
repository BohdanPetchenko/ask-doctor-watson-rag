import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { Injectable } from '@nestjs/common';
import { RUNS_DIRECTORY } from '../config/paths.js';
import type { AnswerRun } from './answer-runs.js';
import type { RetrievalRun } from './retrieval-runs.js';

interface Runs {
  retrieval: RetrievalRun;
  answers: AnswerRun;
}

/** The history of eval runs, kept as files so that it can be committed. */
@Injectable()
export class RunsRepository {
  async findLatest<K extends keyof Runs>(kind: K): Promise<Runs[K] | null> {
    await mkdir(RUNS_DIRECTORY, { recursive: true });
    // Names contain an ISO date, so they sort by time.
    const names = (await readdir(RUNS_DIRECTORY))
      .filter((name) => name.startsWith(`${kind}-`))
      .sort();
    const latest = names.at(-1);
    if (!latest) return null;
    return JSON.parse(await readFile(join(RUNS_DIRECTORY, latest), 'utf8')) as Runs[K];
  }

  /** Returns the file name. */
  async save<K extends keyof Runs>(kind: K, run: Runs[K]): Promise<string> {
    const name = `${kind}-${run.startedAt.replaceAll(':', '-')}.json`;
    await writeFile(join(RUNS_DIRECTORY, name), `${JSON.stringify(run, null, 2)}\n`);
    return name;
  }
}
