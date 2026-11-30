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

async function send(path: string, init: RequestInit & { idempotencyKey?: string }): Promise<Response> {
  const { idempotencyKey, ...rest } = init;
  const headers = new Headers(rest.headers);
  if (rest.body) headers.set('Content-Type', 'application/json');
  if (idempotencyKey) headers.set('Idempotency-Key', idempotencyKey);
  try {
    return await fetch(`/api/bff${path}`, { ...rest, headers });
  } catch {
    throw new ApiError(0, 'The service is not reachable. Try again.');
  }
}

async function readBody(res: Response): Promise<unknown> {
  const text = await res.text();
  try {
    return text ? JSON.parse(text) : null;
  } catch {
    return null; /* not JSON: the fallback message is used */
  }
}

/** Calls the API through the same-origin proxy route (the cookie becomes the bearer token there). */
export async function api<T>(path: string, init: RequestInit & { idempotencyKey?: string } = {}): Promise<T> {
  const res = await send(path, init);
  const body = await readBody(res);
  if (!res.ok) throw toApiError(res.status, body);
  return body as T;
}

/** A read of one page of a list: the body and the total from `X-Total-Count`, or `null` when the API sent none (AC-S14A-12). */
export async function apiPage<T>(path: string): Promise<{ body: T; total: number | null }> {
  const res = await send(path, {});
  const body = await readBody(res);
  if (!res.ok) throw toApiError(res.status, body);
  const raw = res.headers.get('X-Total-Count');
  const total = raw !== null && /^\d+$/.test(raw) ? Number(raw) : null;
  return { body: body as T, total };
}

export function errorMessage(e: unknown): string {
  return e instanceof ApiError ? e.message : FALLBACK;
}
