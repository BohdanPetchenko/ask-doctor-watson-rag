import type { NextFunction, Request, Response } from 'express';

/** `api` is the name of the container, used by the proxy of the web app. */
const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]', 'api']);

/**
 * The API has no accounts and spends money, so it answers only pages of this computer. The check of
 * `Host` stops a website whose name was pointed at 127.0.0.1 (DNS rebinding), the check of `Origin`
 * stops the others. Programs such as curl send no `Origin`.
 */
export function localOnly(request: Request, response: Response, next: NextFunction): void {
  const { host, origin } = request.headers;
  if (isLocal(`http://${host}`) && (origin === undefined || isLocal(origin))) {
    next();
    return;
  }
  response.status(403).json({ statusCode: 403, message: 'Only local requests are allowed' });
}

function isLocal(url: string): boolean {
  // Browsers send the origin "null" from a sandboxed frame, and that is not a URL.
  return URL.canParse(url) && LOCAL_HOSTS.has(new URL(url).hostname);
}
