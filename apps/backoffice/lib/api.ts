import type { ProblemDetails } from '@whitebank/core/shared';

/** An API error. `message` is the problem `detail`, never raw JSON. */
export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    public fieldErrors: Record<string, string> = {},
  ) {
    super(message);
  }
}

const FALLBACK = 'Something went wrong. Try again.';

export function toApiError(status: number, body: unknown): ApiError {
  const p = (body && typeof body === 'object' ? body : {}) as Partial<ProblemDetails>;
  const fields: Record<string, string> = {};
  for (const e of p.errors ?? []) fields[e.field] ??= e.message;
  return new ApiError(status, typeof p.detail === 'string' && p.detail ? p.detail : FALLBACK, fields);
}

/** Calls the API through the same-origin proxy route (the cookie becomes the bearer token there). */
export async function api<T>(path: string, init: RequestInit & { idempotencyKey?: string } = {}): Promise<T> {
  const { idempotencyKey, ...rest } = init;
  const headers = new Headers(rest.headers);
  if (rest.body) headers.set('Content-Type', 'application/json');
  if (idempotencyKey) headers.set('Idempotency-Key', idempotencyKey);
  let res: Response;
  try {
    res = await fetch(`/api/bff${path}`, { ...rest, headers });
  } catch {
    throw new ApiError(0, 'The service is not reachable. Try again.');
  }
  const text = await res.text();
  let body: unknown = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    /* not JSON: the fallback message is used */
  }
  if (!res.ok) throw toApiError(res.status, body);
  return body as T;
}

export function errorMessage(e: unknown): string {
  return e instanceof ApiError ? e.message : FALLBACK;
}
