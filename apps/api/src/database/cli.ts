import { loadEnv } from '../config/env.js';
import { createKnex } from './knex.js';

// Migrations always run from the TypeScript sources: Knex records file names with their
// extension, so mixing .ts and compiled .js files would break its migration history.
const [command, name] = process.argv.slice(2);
const knex = createKnex(loadEnv());

try {
  switch (command) {
    case 'latest':
    case 'rollback': {
      const [batch, files] = (await knex.migrate[command]()) as [number, string[]];
      console.log(files.length ? `Batch ${batch}:\n${files.join('\n')}` : 'Nothing to do.');
      break;
    }
    case 'make':
      if (!name) throw new Error('Usage: npm run db:make-migration -- <name>');
      console.log(`Created ${await knex.migrate.make(name)}`);
      break;
    default:
      throw new Error('Expected a command: latest, rollback or make');
  }
} catch (error) {
  console.error(error);
  process.exitCode = 1;
} finally {
  await knex.destroy();
}
