/**
 * S14a independent acceptance: the collections queue, the rule-set change log and the demo booked-loans list.
 * AC-S14A-01 to 05, 08 and 25. Written from docs/acceptance/s14a-list-pagination.md only.
 */
import { SEED_IDS, TENANT_ID } from '@whitebank/base';
import { bookMaria, loadFeed, resetB } from '../s8b-independent/s8b-support';
import { setFeed } from '../s8a/s8a-support';
import {
  PROBLEM, S8bCtx, boot8b, expectPagingValidation, expectPastEnd, fieldsOf, get, getAs, isSorted, itDb, limitOne, readUnpaged, rowsOf, shutdown, totalHeader, walkPages, withQuery,
} from './s14a-support';

const pad = (n: number) => String(n).padStart(2, '0');

describe('S14a independent acceptance: collections queue, change log, booked loans', () => {
  let ctx: S8bCtx;
  const LOANS = 30;
  const CHANGES = 30;
  const BOOKED = 7;
  let baselineLog = 0;

  beforeAll(async () => {
    ctx = await boot8b();
    // collections: 10 loans at 10 days, 6 at 40, 6 at 45, 8 at 100: many cases share their days past due
    await resetB(ctx);
    const feed: [string, string, number, string, string][] = [];
    for (let i = 1; i <= 10; i++) feed.push([`SIM-P-A${pad(i)}`, `Ten ${i}`, 10, '100.00', '1000.00']);
    for (let i = 1; i <= 6; i++) feed.push([`SIM-P-B${pad(i)}`, `Forty ${i}`, 40, '200.00', '2000.00']);
    for (let i = 1; i <= 6; i++) feed.push([`SIM-P-C${pad(i)}`, `Forty five ${i}`, 45, '300.00', '3000.00']);
    for (let i = 1; i <= 8; i++) feed.push([`SIM-P-D${pad(i)}`, `Hundred ${i}`, 100, '400.00', '4000.00']);
    await setFeed(ctx, feed);
    expect([200, 201]).toContain((await loadFeed(ctx)).status);
    // change log: 30 entries in the far future so they are the newest; entries 5 to 7 and 10 and 11 share a time, the last 10 are all different
    baselineLog = Number((await ctx.ds.query(`SELECT count(*)::int AS n FROM ruleset_change_log`))[0].n);
    for (let i = 0; i < CHANGES; i++) {
      const slot = i >= 5 && i <= 7 ? 5 : i === 11 ? 10 : i;
      const at = new Date(Date.UTC(2099, 0, 1, slot)).toISOString();
      await ctx.ds.query(
        `INSERT INTO ruleset_change_log (tenant_id, ruleset_version_id, action, actor_id, note, created_at) VALUES ($5,$1,'edit',$2,$3,$4)`,
        [SEED_IDS.ruleSetV2, SEED_IDS.celia, `s14a-${pad(i)}`, at, TENANT_ID],
      );
    }
    // booked loans through the real booking flow
    for (let i = 0; i < BOOKED; i++) await bookMaria(ctx);
  }, 600_000);
  afterAll(() => shutdown(ctx));

  describe('collections queue', () => {
    const P = '/collections/queue';
    const token = () => ctx.tokens.jun;

    itDb('AC-S14A-01 with no parameters the object keeps simulated and items, most days past due first, and the header equals the rows', async () => {
      const res = await get(ctx, P, token());
      expect(res.status).toBe(200);
      expect(Object.keys(res.body).sort()).toEqual(['items', 'simulated']);
      expect(res.body.simulated).toBe(true);
      expect(res.body.items).toHaveLength(LOANS);
      expect(totalHeader(res)).toBe(String(LOANS));
      const days = res.body.items.map((c: { daysPastDue: number }) => c.daysPastDue);
      expect(days).toEqual([...days].sort((a, b) => b - a));
      // equal days past due: by account number
      const hundred = res.body.items.filter((c: { daysPastDue: number }) => c.daysPastDue === 100).map((c: { accountNumber: string }) => c.accountNumber);
      expect(hundred).toEqual([...hundred].sort());
    });

    itDb('AC-S14A-02 every page of 4, 7 and 100 returns each case once, in order, across the rows with equal days past due', async () => {
      for (const limit of [4, 7, 100]) expect(await walkPages(ctx, P, token(), limit, LOANS)).toBe(LOANS);
      const w = await get(ctx, withQuery(P, 'limit=5&offset=3'), token());
      const whole = rowsOf((await get(ctx, P, token())).body);
      expect(rowsOf(w.body)).toEqual(whole.slice(3, 8));
      expect(w.body.simulated).toBe(true);
    }, 60_000);

    itDb('AC-S14A-03 invalid limit and offset are 422 naming the field; 1, 100 and 0 are accepted', async () => {
      await expectPagingValidation(ctx, P, token());
      await limitOne(ctx, P, token());
    });

    itDb('AC-S14A-04 an offset past the end is 200, empty, with the true total, and the object keeps simulated', async () => {
      await expectPastEnd(ctx, P, token(), LOANS);
      const res = await get(ctx, withQuery(P, 'offset=500'), token());
      expect(res.body).toEqual({ simulated: true, items: [] });
    });

    itDb('AC-S14A-05 the bucket narrows the total: 31-60 has 12 cases, the last two are the 11th and 12th', async () => {
      const res = await get(ctx, withQuery(P, 'bucket=31-60&limit=5&offset=10'), token());
      expect(res.status).toBe(200);
      expect(res.body.items).toHaveLength(2);
      expect(res.body.items.every((c: { bucket: string }) => c.bucket === '31-60')).toBe(true);
      expect(totalHeader(res)).toBe('12');
      const first = await get(ctx, withQuery(P, 'bucket=1-30&limit=3'), token());
      expect(first.body.items).toHaveLength(3);
      expect(totalHeader(first)).toBe('10');
      expect(totalHeader(await get(ctx, withQuery(P, 'bucket=90%2B'), token()))).toBe('8');
      expect(totalHeader(await get(ctx, withQuery(P, 'bucket=61-90&limit=5'), token()))).toBe('0');
      expect(await walkPages(ctx, `${P}?bucket=31-60`, token(), 5, 12)).toBe(12);
      const bad = await get(ctx, withQuery(P, 'bucket=45-50&limit=5'), token());
      expect(bad.status).toBe(422);
      expect(fieldsOf(bad.body)).toContain('bucket');
    }, 60_000);

    itDb('AC-S14A-08 a wrong role is 403 and no token is 401 with paging parameters', async () => {
      for (const u of ['paolo', 'rina', 'marco', 'ella', 'diane', 'demo', 'celia', 'leo'] as const) {
        const res = await getAs(ctx, withQuery(P, 'limit=1&offset=0'), u);
        expect([u, res.status]).toEqual([u, 403]);
        expect(res.headers['x-total-count']).toBeUndefined();
      }
      expect((await get(ctx, withQuery(P, 'limit=1'), null)).status).toBe(401);
    });
  });

  describe('rule-set change log', () => {
    const P = '/rulesets/change-log';
    const token = () => ctx.extra.celia;
    const mine = (rows: Record<string, unknown>[]) => rows.filter((r) => String(r.note ?? '').startsWith('s14a-'));

    itDb('AC-S14A-01 with no parameters the array holds every entry, oldest first, and the header equals its length', async () => {
      const res = await get(ctx, P, token());
      expect(res.status).toBe(200);
      expect(Array.isArray(res.body)).toBe(true);
      expect(res.body).toHaveLength(baselineLog + CHANGES);
      expect(totalHeader(res)).toBe(String(baselineLog + CHANGES));
      expect(isSorted(res.body.map((e: { at: string }) => e.at), 'asc')).toBe(true);
      expect(mine(res.body)).toHaveLength(CHANGES);
      // entries that share a time are ordered by id
      const tied = res.body.filter((e: { note: string }) => ['s14a-05', 's14a-06', 's14a-07'].includes(e.note));
      expect(new Set(tied.map((e: { at: string }) => e.at)).size).toBe(1);
      expect(tied.map((e: { id: string }) => e.id)).toEqual(tied.map((e: { id: string }) => e.id).sort());
    });

    itDb('AC-S14A-02 every page of 4, 7 and 100 holds each entry once in the unpaged order, with tied times', async () => {
      for (const limit of [4, 7, 100]) expect(await walkPages(ctx, P, token(), limit, baselineLog + CHANGES)).toBe(baselineLog + CHANGES);
    }, 60_000);

    itDb('AC-S14A-25 order=desc gives the 10 newest entries newest first, and pages', async () => {
      const asc = rowsOf((await get(ctx, P, token())).body);
      const res = await get(ctx, withQuery(P, 'order=desc&limit=10'), token());
      expect(res.status).toBe(200);
      expect(totalHeader(res)).toBe(String(baselineLog + CHANGES));
      expect(rowsOf(res.body)).toEqual([...asc.slice(-10)].reverse());
      expect(isSorted(rowsOf(res.body).map((e) => e.at as string), 'desc')).toBe(true);
      const desc = await get(ctx, withQuery(P, 'order=desc'), token());
      expect(desc.status).toBe(200);
      expect(rowsOf(desc.body)).toHaveLength(baselineLog + CHANGES);
      expect(isSorted(rowsOf(desc.body).map((e) => e.at as string), 'desc')).toBe(true);
      expect(totalHeader(desc)).toBe(String(baselineLog + CHANGES));
      const pages = [] as unknown[];
      for (let offset = 0; offset < baselineLog + CHANGES; offset += 7) pages.push(...rowsOf((await get(ctx, withQuery(P, `order=desc&limit=7&offset=${offset}`), token())).body));
      expect(pages).toEqual(rowsOf(desc.body));
      expect(new Set(pages.map((p) => JSON.stringify(p))).size).toBe(baselineLog + CHANGES);
      expect((await get(ctx, withQuery(P, 'order=asc&limit=3'), token())).body).toEqual(asc.slice(0, 3));
    }, 60_000);

    itDb('AC-S14A-25 any other order value is 422 problem+json naming order', async () => {
      for (const qs of ['order=newest', 'order=DESC', 'order=desc,asc', 'order=desc&order=x']) {
        const res = await get(ctx, withQuery(P, qs), token());
        expect([qs, res.status]).toEqual([qs, 422]);
        expect(res.headers['content-type']).toMatch(PROBLEM);
        expect(fieldsOf(res.body)).toContain('order');
      }
    });

    itDb('AC-S14A-03 invalid limit and offset are 422 naming the field; 1, 100 and 0 are accepted', async () => {
      await expectPagingValidation(ctx, P, token());
      await limitOne(ctx, P, token());
    });

    itDb('AC-S14A-04 an offset past the end is 200, empty, with the true total, in both orders', async () => {
      await expectPastEnd(ctx, P, token(), baselineLog + CHANGES);
      await expectPastEnd(ctx, withQuery(P, 'order=desc'), token(), baselineLog + CHANGES);
    });

    itDb('AC-S14A-08 other roles are 403 and no token is 401 with paging parameters; the tenant administrator may read', async () => {
      for (const u of ['paolo', 'rina', 'marco', 'ella', 'diane', 'demo', 'jun'] as const) {
        for (const qs of ['limit=1', 'order=desc&limit=1']) {
          const res = await getAs(ctx, withQuery(P, qs), u);
          expect([u, qs, res.status]).toEqual([u, qs, 403]);
        }
      }
      expect((await get(ctx, withQuery(P, 'limit=1'), null)).status).toBe(401);
      expect((await get(ctx, withQuery(P, 'order=desc'), null)).status).toBe(401);
      expect((await getAs(ctx, withQuery(P, 'limit=1'), 'leo')).status).toBe(200);
    });
  });

  describe('demo booked loans', () => {
    const P = '/dev/booked-loans';
    const token = () => ctx.tokens.demo;

    itDb('AC-S14A-01 with no parameters the object keeps simulated and items and the header equals the rows', async () => {
      const res = await get(ctx, P, token());
      expect(res.status).toBe(200);
      expect(Object.keys(res.body).sort()).toEqual(['items', 'simulated']);
      expect(res.body.simulated).toBe(true);
      expect(res.body.items.length).toBeGreaterThanOrEqual(BOOKED);
      expect(totalHeader(res)).toBe(String(res.body.items.length));
      expect(res.body.items[0]).toMatchObject({ simulated: true, accountNumber: expect.any(String), applicationId: expect.any(String), borrowerName: expect.any(String) });
    });

    itDb('AC-S14A-02 every page of 3 and 100 returns each loan once, in the unpaged order', async () => {
      const total = (await readUnpaged(ctx, P, token())).length;
      expect(await walkPages(ctx, P, token(), 3, total)).toBe(total);
      expect(await walkPages(ctx, P, token(), 100, total)).toBe(total);
      expect(await walkPages(ctx, P, token(), 1, total)).toBe(total);
    }, 60_000);

    itDb('AC-S14A-03 invalid limit and offset are 422 naming the field; 1, 100 and 0 are accepted', async () => {
      await expectPagingValidation(ctx, P, token());
      await limitOne(ctx, P, token());
    });

    itDb('AC-S14A-04 an offset past the end is 200, empty, with the true total', async () => {
      const total = (await readUnpaged(ctx, P, token())).length;
      await expectPastEnd(ctx, P, token(), total);
      expect((await get(ctx, withQuery(P, 'offset=500'), token())).body).toEqual({ simulated: true, items: [] });
    });

    itDb('AC-S14A-08 other roles are 403 and no token is 401 with paging parameters', async () => {
      for (const u of ['paolo', 'rina', 'marco', 'ella', 'diane', 'jun', 'celia', 'leo'] as const) {
        const res = await getAs(ctx, withQuery(P, 'limit=1'), u);
        expect([u, res.status]).toEqual([u, 403]);
        expect(res.headers['x-total-count']).toBeUndefined();
      }
      expect((await get(ctx, withQuery(P, 'limit=1'), null)).status).toBe(401);
      expect((await get(ctx, withQuery(P, 'limit=1&offset=0'), null)).status).toBe(401);
    });
  });
});
