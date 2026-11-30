import { randomUUID } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';

const WELL_FORMED_ID = /^[A-Za-z0-9._-]{1,128}$/;

type Req = IncomingMessage & { baseUrl?: string; route?: { path?: string } };

/**
 * Sets X-Request-Id and writes one JSON line per request.
 * Only id, method, route pattern, status and duration are ever logged.
 */
export function requestLogger(write: (line: string) => void = (l) => process.stdout.write(l + '\n')) {
  return (req: Req, res: ServerResponse, next: () => void): void => {
    const sent = req.headers['x-request-id'];
    const requestId = typeof sent === 'string' && WELL_FORMED_ID.test(sent) ? sent : randomUUID();
    res.setHeader('X-Request-Id', requestId);
    const start = process.hrtime.bigint();
    res.on('finish', () => {
      write(
        JSON.stringify({
          requestId,
          method: req.method,
          // Route pattern, never the raw path: ids and query strings stay out of the log.
          route: req.route?.path === undefined ? 'unmatched' : `${req.baseUrl ?? ''}${req.route.path}`,
          status: res.statusCode,
          durationMs: Number(process.hrtime.bigint() - start) / 1e6,
        }),
      );
    });
    next();
  };
}
