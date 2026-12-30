import type { NestExpressApplication } from '@nestjs/platform-express';
import { localOnly } from './local-only.js';

/**
 * Settings of the HTTP server, shared with the tests. The application must be created with
 * `bodyParser: false`. By default Nest also reads HTML forms, which any website may send here
 * without asking the browser for permission. JSON from another website needs that permission.
 */
export function configureHttp(app: NestExpressApplication): void {
  app.use(localOnly);
  app.useBodyParser('json');
}
