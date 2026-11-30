import { testing } from '@whitebank/base';
import type { ConsentRecordsDto } from '@whitebank/core';
import { PROBLEM, S8bCtx, boot8b, call, fieldsOf, itDb, loadFeed, shutdown } from '../s8b-independent/s8b-support';
import { OK, book, created, newApplicant } from '../support';
import { escalated, failedBooking } from '../s3/s3-support';

type Who = 'paolo' | 'rina' | 'marco' | 'ella' | 'diane' | 'jun' | 'demo' | 'celia';

interface Route {
  name: string;
  path: string;
  who: Who;
  /** A role that is signed in but not allowed on the route. */
  wrong: Who;
  /** The rows of the body, whatever its shape. */
  rows: (body: unknown) => unknown[];
  /** A key that is unique per row, to prove each row is seen once. */
  key: (row: unknown) => string;
}

const field = (name: string) => (row: unknown) => String((row as Record<string, unknown>)[name]);
const arr = (body: unknown) => body as unknown[];
const items = (body: unknown) => (body as { items: unknown[] }).items;
const records = (body: unknown) => (body as ConsentRecordsDto).records;

const ROUTES: Route[] = [
  { name: 'applications', path: '/applications', who: 'paolo', wrong: 'jun', rows: arr, key: field('id') },
  { name: 'referral queue', path: '/queues/referral', who: 'paolo', wrong: 'rina', rows: arr, key: field('applicationId') },
  { name: 'approval queue', path: '/queues/approval', who: 'rina', wrong: 'paolo', rows: arr, key: field('applicationId') },
  { name: 'booking failed', path: '/queues/booking-failed', who: 'marco', wrong: 'paolo', rows: arr, key: field('applicationId') },
  { name: 'compliance queue', path: '/queues/compliance', who: 'diane', wrong: 'paolo', rows: arr, key: field('applicationId') },
  { name: 'consent records', path: '/consent-records', who: 'diane', wrong: 'paolo', rows: records, key: (r) => `${field('applicationId')(r)}/${field('type')(r)}` },
  { name: 'collections queue', path: '/collections/queue', who: 'jun', wrong: 'paolo', rows: items, key: field('id') },
  { name: 'change log', path: '/rulesets/change-log', who: 'celia', wrong: 'paolo', rows: arr, key: field('id') },
  { name: 'booked loans', path: '/dev/booked-loans', who: 'demo', wrong: 'paolo', rows: items, key: field('accountNumber') },
];

const SHORT: { path: string; who: Who }[] = [
  { path: '/applicants', who: 'paolo' },
  { path: '/products', who: 'paolo' },
  { path: '/override-reasons', who: 'paolo' },
  { path: '/rulesets', who: 'celia' },
  { path: '/rulesets/approvers', who: 'celia' },
  { path: '/reports/funnel', who: 'ella' },
  { path: '/queues/booking-reconciliation', who: 'marco' },
];

describe('S14a acceptance: list pagination (API)', () => {
  let ctx: S8bCtx;
  let a: S8bCtx | undefined;
  const token = (w: Who) => (w === 'celia' ? ctx.extra.celia : ctx.tokens[w]);
  const get = (path: string, who: Who, query = '') => call(ctx, 'get', `${path}${query}`, token(who));

  async function count(status: 'Referred' | 'Recommended' | 'Auto-approved', n: number) {
    const ids: string[] = [];
    for (let i = 0; i < n; i++) ids.push(await testing.createApplicationInStatus(ctx.ds, { status, applicantId: await newApplicant(ctx) }));
    return ids;
  }

  /** Walks every page of a route at the given size and returns the keys in order, checking each header on the way. */
  async function walk(r: Route, size: number, query = ''): Promise<string[]> {
    const all = await get(r.path, r.who, query);
    const total = r.rows(all.body).length;
    const seen: string[] = [];
    for (let offset = 0; offset < total + size; offset += size) {
      const res = await get(r.path, r.who, `${query ? `${query}&` : '?'}limit=${size}&offset=${offset}`);
      expect(res.status).toBe(200);
      expect(res.headers['x-total-count']).toBe(String(total));
      const rows = r.rows(res.body);
      expect(rows.length).toBeLessThanOrEqual(size);
      seen.push(...rows.map(r.key));
    }
    return seen;
  }

  beforeAll(async () => {
    if (!process.env.DATABASE_URL) return;
    ctx = a = await boot8b();
    await count('Referred', 7);
    await count('Recommended', 7);
    await count('Auto-approved', 6);
    for (let i = 0; i < 6; i++) await failedBooking(ctx);
    for (let i = 0; i < 6; i++) await escalated(ctx);
    await loadFeed(ctx);
    for (let i = 0; i < 3; i++) {
      const app = await created(ctx, await newApplicant(ctx));
      expect(OK).toContain((await call(ctx, 'post', `/applications/${app.id}/accept-offer`, ctx.tokens.paolo)).status);
      expect(OK).toContain((await book(ctx, app.id)).status);
    }
    // Two rule-set steps, so the change log has several rows.
    const d = await call(ctx, 'post', '/rulesets', ctx.extra.celia, {});
    expect(d.status).toBe(201);
    expect((await call(ctx, 'post', `/rulesets/${d.body.id}/submit`, ctx.extra.celia)).status).toBe(200);
    expect((await call(ctx, 'post', `/rulesets/${d.body.id}/approve`, ctx.extra.leo)).status).toBe(200);
  }, 180000);
  afterAll(() => shutdown(a));

  itDb('AC-S14A-01 with no parameters each paged route answers its old body and X-Total-Count equals the rows returned', async () => {
    for (const r of ROUTES) {
      const res = await get(r.path, r.who);
      expect(res.status).toBe(200);
      const rows = r.rows(res.body);
      expect(rows.length).toBeGreaterThan(0);
      expect(res.headers['x-total-count']).toBe(String(rows.length));
    }
    expect(Array.isArray((await get('/applications', 'paolo')).body)).toBe(true);
    expect(Object.keys((await get('/collections/queue', 'jun')).body).sort()).toEqual(['items', 'simulated']);
    expect(Object.keys((await get('/dev/booked-loans', 'demo')).body).sort()).toEqual(['items', 'simulated']);
    expect(Object.keys((await get('/consent-records', 'diane')).body).sort()).toEqual(['records', 'total']);
  });

  itDb('AC-S14A-02 limit and offset return a window of the same ordered list and walking every page sees each row once', async () => {
    for (const r of ROUTES) {
      const unpaged = r.rows((await get(r.path, r.who)).body).map(r.key);
      const window = r.rows((await get(r.path, r.who, '?limit=2&offset=1')).body).map(r.key);
      expect(window).toEqual(unpaged.slice(1, 3));
      for (const size of [1, 3]) expect(await walk(r, size)).toEqual(unpaged);
    }
  });

  itDb('AC-S14A-02 rows that share the sort value are not repeated or lost across pages', async () => {
    const ids = await count('Auto-approved', 5);
    await ctx.ds.query(`UPDATE applications SET created_at = $1 WHERE id = ANY($2)`, ['2030-01-01T00:00:00Z', ids]);
    const r = ROUTES[0];
    const unpaged = r.rows((await get(r.path, r.who)).body).map(r.key);
    expect(new Set(unpaged).size).toBe(unpaged.length);
    expect(await walk(r, 2)).toEqual(unpaged);
    // the tied rows sit together and in id order (descending), whatever the page edge
    const tied = unpaged.slice(0, 5);
    expect([...tied].sort().reverse()).toEqual(tied);
    expect(new Set(tied)).toEqual(new Set(ids));
  });

  itDb('AC-S14A-03 an invalid limit or offset is 422 problem+json naming the field; the boundary values are accepted', async () => {
    for (const r of ROUTES) {
      for (const bad of ['limit=0', 'limit=101', 'limit=2.5', 'limit=abc']) {
        const res = await get(r.path, r.who, `?${bad}`);
        expect(res.status).toBe(422);
        expect(res.headers['content-type']).toMatch(PROBLEM);
        expect(fieldsOf(res.body)).toEqual(['limit']);
      }
      for (const bad of ['offset=-1', 'offset=abc']) {
        const res = await get(r.path, r.who, `?${bad}`);
        expect(res.status).toBe(422);
        expect(res.headers['content-type']).toMatch(PROBLEM);
        expect(fieldsOf(res.body)).toEqual(['offset']);
      }
      for (const ok of ['limit=1', 'limit=100', 'offset=0', 'limit=100&offset=0']) expect((await get(r.path, r.who, `?${ok}`)).status).toBe(200);
    }
  });

  itDb('AC-S14A-04 an offset past the end is an empty 200 with the true total', async () => {
    for (const r of ROUTES) {
      const total = r.rows((await get(r.path, r.who)).body).length;
      const res = await get(r.path, r.who, '?limit=5&offset=9999');
      expect(res.status).toBe(200);
      expect(r.rows(res.body)).toEqual([]);
      expect(res.headers['x-total-count']).toBe(String(total));
    }
    const consent = await get('/consent-records', 'diane', '?limit=5&offset=9999');
    expect((consent.body as ConsentRecordsDto).total).toBe(Number(consent.headers['x-total-count']));
  });

  itDb('AC-S14A-05 the total counts only what the role may see and what the filters keep', async () => {
    const officer = await get('/applications', 'paolo', '?limit=1');
    for (const who of ['rina', 'marco', 'diane', 'demo'] as const) {
      const res = await get('/applications', who, '?limit=1');
      const all = await get('/applications', who);
      expect(res.status).toBe(200);
      expect(res.headers['x-total-count']).toBe(String(arr(all.body).length));
      expect(Number(res.headers['x-total-count'])).toBeLessThan(Number(officer.headers['x-total-count']));
    }
    expect((await get('/applications', 'demo', '?limit=1')).headers['x-total-count']).toBe('0');
    for (const q of ['?status=revoked', '?type=terms', '?status=active&type=credit_check']) {
      const all = await get('/consent-records', 'diane', q);
      const page = await get('/consent-records', 'diane', `${q}&limit=1`);
      expect(page.headers['x-total-count']).toBe(String((all.body as ConsentRecordsDto).total));
      expect((page.body as ConsentRecordsDto).total).toBe((all.body as ConsentRecordsDto).total);
    }
    const bucket = (items((await get('/collections/queue', 'jun')).body)[0] as { bucket: string }).bucket;
    const inBucket = await get('/collections/queue', 'jun', `?bucket=${encodeURIComponent(bucket)}`);
    const paged = await get('/collections/queue', 'jun', `?bucket=${encodeURIComponent(bucket)}&limit=1`);
    expect(paged.headers['x-total-count']).toBe(String(items(inBucket.body).length));
    expect((await get('/collections/queue', 'jun', '?bucket=nonsense&limit=1')).status).toBe(422);
  });

  itDb('AC-S14A-06 the status filter keeps one status, composes with visibility and paging, and an unknown status is 422', async () => {
    const referred = await get('/applications', 'paolo', '?status=Referred');
    expect(arr(referred.body).length).toBeGreaterThanOrEqual(7);
    expect(arr(referred.body).every((x) => (x as { status: string }).status === 'Referred')).toBe(true);
    expect(referred.headers['x-total-count']).toBe(String(arr(referred.body).length));
    const page = await get('/applications', 'paolo', '?status=Referred&limit=2&offset=2');
    expect(arr(page.body)).toHaveLength(2);
    expect(page.headers['x-total-count']).toBe(String(arr(referred.body).length));
    // The approver sees only cases with a recommendation: the filter cannot widen that.
    const approver = await get('/applications', 'rina', '?status=Referred');
    expect(arr(approver.body).every((x) => (x as { status: string }).status === 'Referred')).toBe(true);
    const approverAll = await get('/applications', 'rina');
    expect(arr(approver.body).length).toBeLessThanOrEqual(arr(approverAll.body).length);
    expect((await get('/applications', 'rina', '?status=Auto-approved')).headers['x-total-count']).toBe(
      String(arr(approverAll.body).filter((x) => (x as { status: string }).status === 'Auto-approved').length),
    );
    const bad = await get('/applications', 'paolo', '?status=Nope');
    expect(bad.status).toBe(422);
    expect(fieldsOf(bad.body)).toEqual(['status']);
  });

  itDb('AC-S14A-25 the change log is oldest first by default, order=desc is newest first and pages, another order is 422', async () => {
    const asc = (await get('/rulesets/change-log', 'celia')).body as { id: string; at: string }[];
    expect(asc.length).toBeGreaterThanOrEqual(3);
    const times = asc.map((x) => Date.parse(x.at));
    expect(times).toEqual([...times].sort((x, y) => x - y));
    expect((await get('/rulesets/change-log', 'celia', '?order=asc')).body).toEqual(asc);
    const desc = await get('/rulesets/change-log', 'celia', '?order=desc');
    expect((desc.body as { id: string }[]).map((x) => x.id)).toEqual(asc.map((x) => x.id).reverse());
    const page = await get('/rulesets/change-log', 'celia', '?order=desc&limit=2&offset=1');
    expect((page.body as { id: string }[]).map((x) => x.id)).toEqual(asc.map((x) => x.id).reverse().slice(1, 3));
    expect(page.headers['x-total-count']).toBe(String(asc.length));
    const bad = await get('/rulesets/change-log', 'celia', '?order=sideways');
    expect(bad.status).toBe(422);
    expect(fieldsOf(bad.body)).toEqual(['order']);
  });

  itDb('AC-S14A-08 a wrong role is 403 and no token is 401 on every paged route, with paging parameters', async () => {
    for (const r of ROUTES) {
      expect((await get(r.path, r.wrong, '?limit=1&offset=0')).status).toBe(403);
      expect((await call(ctx, 'get', `${r.path}?limit=1&offset=0`)).status).toBe(401);
    }
  });

  itDb('AC-S14A-24 the short lists ignore limit, send no X-Total-Count and answer the whole list', async () => {
    const caseId = (arr((await get('/applications', 'paolo')).body)[0] as { id: string }).id;
    const short = [...SHORT, { path: `/applications/${caseId}/history`, who: 'paolo' as Who }, { path: `/applications/${caseId}/consents`, who: 'paolo' as Who }];
    for (const s of short) {
      const whole = await get(s.path, s.who);
      const limited = await get(s.path, s.who, '?limit=1');
      expect(whole.status).toBe(200);
      expect(limited.status).toBe(200);
      // Reports carry a generation time, so an object is compared by its fields.
      if (Array.isArray(whole.body)) expect(limited.body).toEqual(whole.body);
      else expect(Object.keys(limited.body).sort()).toEqual(Object.keys(whole.body).sort());
      expect(limited.headers['x-total-count']).toBeUndefined();
      expect(whole.headers['x-total-count']).toBeUndefined();
    }
    expect(arr((await get('/applicants', 'paolo', '?limit=1')).body).length).toBeGreaterThan(1);
  });

  itDb('AC-S14A-07 consent records answer at most 200 rows with no paging, and page the whole set past 200', async () => {
    // 70 more cases of three consents each, so the list holds well over 200 records.
    for (let i = 0; i < 70; i++) await testing.createApplicationInStatus(ctx.ds, { status: 'Auto-approved', applicantId: await newApplicant(ctx) });
    const plain = await get('/consent-records', 'diane');
    const body = plain.body as ConsentRecordsDto;
    expect(body.records).toHaveLength(200);
    expect(body.total).toBeGreaterThan(200);
    expect(plain.headers['x-total-count']).toBe(String(body.total));
    const deep = await get('/consent-records', 'diane', '?limit=100&offset=200');
    const deepBody = deep.body as ConsentRecordsDto;
    expect(deepBody.records.length).toBeGreaterThan(0);
    expect(deepBody.total).toBe(body.total);
    expect(deep.headers['x-total-count']).toBe(String(body.total));
    expect(deepBody.records.length).toBe(Math.min(100, body.total - 200));
    const gone = await get('/consent-records', 'diane', `?limit=10&offset=${body.total + 50}`);
    expect((gone.body as ConsentRecordsDto).records).toEqual([]);
    expect((gone.body as ConsentRecordsDto).total).toBe(body.total);
    expect(gone.headers['x-total-count']).toBe(String(body.total));
  }, 180000);
});
