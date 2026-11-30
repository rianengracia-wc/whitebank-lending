/**
 * S14a independent acceptance plumbing. Written from docs/acceptance/s14a-list-pagination.md and the frozen
 * paging contract (packages/core page-query.ts, paging.ts) only. A helper never defaults "no token": a token is
 * `string | null` and the caller passes null explicitly.
 */
import { randomUUID } from 'node:crypto';
import type { Response } from 'supertest';
import { testing } from '@whitebank/base';
import { S8bCtx, boot8b, call } from '../s8b-independent/s8b-support';
import { newApplicant } from '../support';

export { boot8b, call, newApplicant, testing };
export { PROBLEM, fieldsOf, itDb, shutdown } from '../s8b-independent/s8b-support';
export type { S8bCtx };
import { PROBLEM, fieldsOf } from '../s8b-independent/s8b-support';

export type Row = Record<string, unknown>;
export type TokenName = keyof S8bCtx['tokens'] | 'celia' | 'leo';
export const ALL_TOKEN_NAMES: TokenName[] = ['paolo', 'rina', 'marco', 'ella', 'diane', 'demo', 'jun', 'celia', 'leo'];

export const tokenOf = (ctx: S8bCtx, name: TokenName): string => (name === 'celia' || name === 'leo' ? ctx.extra[name] : ctx.tokens[name]);

/** token is required: pass null for "no token". */
export const get = (ctx: S8bCtx, path: string, token: string | null): Promise<Response> => call(ctx, 'get', path, token ?? undefined) as unknown as Promise<Response>;
export const getAs = (ctx: S8bCtx, path: string, name: TokenName): Promise<Response> => get(ctx, path, tokenOf(ctx, name));

/** Adds a query string to a path that may already have one. */
export const withQuery = (path: string, qs: string): string => (qs === '' ? path : `${path}${path.includes('?') ? '&' : '?'}${qs}`);

/** The rows of a paged answer: an array, or the `records` or `items` of an object-bodied one. */
export function rowsOf(body: unknown): Row[] {
  if (Array.isArray(body)) return body as Row[];
  const b = body as { records?: Row[]; items?: Row[] };
  const rows = b.records ?? b.items;
  if (!Array.isArray(rows)) throw new Error(`no rows in body: ${JSON.stringify(body).slice(0, 200)}`);
  return rows;
}
export const totalHeader = (res: Response): string | undefined => res.headers['x-total-count'] as string | undefined;
const key = (r: Row): string => JSON.stringify(r);

export const PAGE_ROUTES = [
  '/applications',
  '/queues/referral',
  '/queues/approval',
  '/queues/booking-failed',
  '/queues/compliance',
  '/consent-records',
  '/collections/queue',
  '/rulesets/change-log',
  '/dev/booked-loans',
] as const;

/** Who may read each paged route (from the role table in packages/core) and who may not. */
export const ROUTE_ACCESS: Record<(typeof PAGE_ROUTES)[number], { allowed: TokenName; denied: TokenName[] }> = {
  '/applications': { allowed: 'paolo', denied: ['demo', 'jun', 'celia', 'leo'] },
  '/queues/referral': { allowed: 'paolo', denied: ['rina', 'marco', 'ella', 'diane', 'demo', 'jun', 'celia', 'leo'] },
  '/queues/approval': { allowed: 'rina', denied: ['paolo', 'marco', 'ella', 'diane', 'demo', 'jun', 'celia', 'leo'] },
  '/queues/booking-failed': { allowed: 'marco', denied: ['paolo', 'rina', 'diane', 'demo', 'jun', 'celia', 'leo'] },
  '/queues/compliance': { allowed: 'diane', denied: ['paolo', 'rina', 'marco', 'ella', 'demo', 'jun', 'celia', 'leo'] },
  '/consent-records': { allowed: 'diane', denied: ['paolo', 'rina', 'marco', 'ella', 'demo', 'jun', 'celia', 'leo'] },
  '/collections/queue': { allowed: 'jun', denied: ['paolo', 'rina', 'marco', 'ella', 'diane', 'demo', 'celia', 'leo'] },
  '/rulesets/change-log': { allowed: 'celia', denied: ['paolo', 'rina', 'marco', 'ella', 'diane', 'demo', 'jun'] },
  '/dev/booked-loans': { allowed: 'demo', denied: ['paolo', 'rina', 'marco', 'ella', 'diane', 'jun', 'celia', 'leo'] },
};

/** AC-S14A-01: the unpaged answer, with X-Total-Count equal to the rows returned (or the body total for consent records). Returns the rows. */
export async function readUnpaged(ctx: S8bCtx, path: string, token: string | null, expectedTotal?: number): Promise<Row[]> {
  const res = await get(ctx, path, token);
  expect(res.status).toBe(200);
  const rows = rowsOf(res.body);
  const bodyTotal = (res.body as { total?: number }).total;
  expect(totalHeader(res)).toBe(String(bodyTotal ?? rows.length));
  if (expectedTotal !== undefined) expect(Number(totalHeader(res))).toBe(expectedTotal);
  return rows;
}

/**
 * AC-S14A-02 and 04: walks every page of `limit` rows. Each window equals the matching slice of the unpaged list,
 * every answer states the same true total, and the pages together hold every row once. Returns the total.
 */
export async function walkPages(ctx: S8bCtx, path: string, token: string | null, limit: number, expectedTotal: number): Promise<number> {
  const unpaged = await get(ctx, path, token);
  expect(unpaged.status).toBe(200);
  const all = rowsOf(unpaged.body);
  const total = Number(totalHeader(unpaged));
  expect(total).toBe(expectedTotal);
  const seen: Row[] = [];
  for (let offset = 0; offset < total; offset += limit) {
    const res = await get(ctx, withQuery(path, `limit=${limit}&offset=${offset}`), token);
    expect([offset, res.status]).toEqual([offset, 200]);
    expect([offset, totalHeader(res)]).toEqual([offset, String(total)]);
    const page = rowsOf(res.body);
    expect(page.length).toBe(Math.min(limit, total - offset));
    if (!Array.isArray(res.body)) expect(Object.keys(res.body as object).sort()).toEqual(Object.keys(unpaged.body as object).sort());
    seen.push(...page);
  }
  expect(seen.length).toBe(total);
  expect(new Set(seen.map(key)).size).toBe(total);
  // the windows are the same ordered list as the unpaged answer
  expect(seen.slice(0, all.length)).toEqual(all.slice(0, seen.length));
  return total;
}

/** AC-S14A-04: an offset past the end answers 200, an empty list and the true total. */
export async function expectPastEnd(ctx: S8bCtx, path: string, token: string | null, expectedTotal: number, offset = 500): Promise<void> {
  for (const qs of [`offset=${offset}`, `limit=10&offset=${offset}`]) {
    const res = await get(ctx, withQuery(path, qs), token);
    expect([qs, res.status]).toEqual([qs, 200]);
    expect(rowsOf(res.body)).toEqual([]);
    expect([qs, totalHeader(res)]).toEqual([qs, String(expectedTotal)]);
    const bodyTotal = (res.body as { total?: number }).total;
    if (bodyTotal !== undefined) expect(bodyTotal).toBe(expectedTotal);
  }
}

/** AC-S14A-03: every invalid value is 422 problem+json naming the field; the boundary values are 200. */
export async function expectPagingValidation(ctx: S8bCtx, path: string, token: string | null): Promise<void> {
  const invalid: [string, string][] = [
    ['limit', '0'], ['limit', '101'], ['limit', '2.5'], ['limit', 'abc'], ['offset', '-1'], ['offset', 'abc'],
  ];
  for (const [field, value] of invalid) {
    const res = await get(ctx, withQuery(path, `${field}=${value}`), token);
    expect([field, value, res.status]).toEqual([field, value, 422]);
    expect(res.headers['content-type']).toMatch(PROBLEM);
    expect([field, value, fieldsOf(res.body)]).toEqual([field, value, expect.arrayContaining([field])]);
  }
  for (const qs of ['limit=1', 'limit=100', 'offset=0', 'limit=100&offset=0', 'limit=1&offset=0']) {
    const res = await get(ctx, withQuery(path, qs), token);
    expect([qs, res.status]).toEqual([qs, 200]);
    expect(totalHeader(res)).toBeDefined();
  }
}

/** A window never holds more than `limit` rows and `limit` 1 holds at most one. */
export async function limitOne(ctx: S8bCtx, path: string, token: string | null): Promise<void> {
  const res = await get(ctx, withQuery(path, 'limit=1'), token);
  expect(res.status).toBe(200);
  expect(rowsOf(res.body).length).toBeLessThanOrEqual(1);
}

/** Creates `n` applications straight in `status` (fixture), each for its own applicant. Returns the ids in creation order. */
export async function fixtures(ctx: S8bCtx, status: NonNullable<testing.TestApplicationOptions['status']>, n: number, over: Partial<testing.TestApplicationOptions> = {}): Promise<string[]> {
  const ids: string[] = [];
  for (let i = 0; i < n; i++) {
    // a Booking failed row needs its own idempotency key (unique constraint)
    const failedBooking = status === 'Booking failed' ? { key: `k-s14a-${randomUUID()}` } : undefined;
    ids.push(await testing.createApplicationInStatus(ctx.ds, { status, applicantId: await newApplicant(ctx), failedBooking, ...over }));
  }
  return ids;
}

export const setCreatedAt = (ctx: S8bCtx, ids: string[], iso: string) =>
  ctx.ds.query(`UPDATE applications SET created_at = $2 WHERE id = ANY($1)`, [ids, iso]);
export const setUpdatedAt = (ctx: S8bCtx, ids: string[], iso: string) =>
  ctx.ds.query(`UPDATE applications SET updated_at = $2 WHERE id = ANY($1)`, [ids, iso]);

/** Non-increasing or non-decreasing ISO timestamps. */
export const isSorted = (values: string[], dir: 'asc' | 'desc'): boolean =>
  values.every((v, i) => i === 0 || (dir === 'asc' ? Date.parse(values[i - 1]) <= Date.parse(v) : Date.parse(values[i - 1]) >= Date.parse(v)));
