/**
 * S14a independent acceptance: GET /consent-records past the 200-row cap, filters and totals.
 * AC-S14A-01 to 05, 07 and 08 for this route. Written from docs/acceptance/s14a-list-pagination.md only.
 */
import { S8bCtx, boot8b, call, expectPagingValidation, expectPastEnd, fixtures, get, getAs, itDb, newApplicant, shutdown, totalHeader, walkPages, withQuery } from './s14a-support';
import { created } from '../support';

interface Records {
  records: { applicationId: string; type: string; status: string; changedAt: string }[];
  total: number;
}

describe('S14a independent acceptance: consent records', () => {
  let ctx: S8bCtx;
  const REVOKED = 5;
  const MARKETING = 2;

  beforeAll(async () => {
    ctx = await boot8b();
    // 80 fixture cases carry the three F1 consents each: 240 records, beyond the 200 cap
    await fixtures(ctx, 'Auto-approved', 80);
    const viaApi: string[] = [];
    for (let i = 0; i < REVOKED; i++) {
      viaApi.push((await created(ctx, await newApplicant(ctx))).id);
    }
    for (const id of viaApi) {
      expect((await call(ctx, 'post', `/applications/${id}/consents/data_processing/revoke`, ctx.tokens.paolo, { reason: 'borrower withdrew at branch' })).status).toBeLessThan(300);
    }
    for (const id of viaApi.slice(0, MARKETING)) {
      expect((await call(ctx, 'post', `/applications/${id}/consents/marketing/grant`, ctx.tokens.paolo)).status).toBeLessThan(300);
    }
  }, 300_000);
  afterAll(() => shutdown(ctx));

  const list = (qs = '') => getAs(ctx, withQuery('/consent-records', qs), 'diane');
  const body = async (qs = '') => {
    const res = await list(qs);
    expect(res.status).toBe(200);
    return { res, data: res.body as Records };
  };

  itDb('AC-S14A-07 with no paging at most 200 rows come back with the full body total, and the header equals that total', async () => {
    const { res, data } = await body();
    expect(data.records).toHaveLength(200);
    expect(data.total).toBeGreaterThan(200);
    expect(data.total).toBeGreaterThanOrEqual(80 * 3 + REVOKED * 3);
    expect(totalHeader(res)).toBe(String(data.total));
    expect(Object.keys(data).sort()).toEqual(['records', 'total']);
  });

  itDb('AC-S14A-07 limit and offset page the whole filtered set past 200: the last window, a window across the cap, and a walk of every page', async () => {
    const full = (await body()).data;
    const total = full.total;
    const last = await body(`limit=100&offset=200`);
    expect(last.data.records).toHaveLength(total - 200);
    expect(last.data.total).toBe(total);
    expect(totalHeader(last.res)).toBe(String(total));
    const across = await body(`limit=100&offset=150`);
    expect(across.data.records).toHaveLength(100);
    expect(across.data.records.slice(0, 50)).toEqual(full.records.slice(150, 200));
    expect(across.data.total).toBe(total);
    expect(totalHeader(across.res)).toBe(String(total));
    const pages: Records['records'] = [];
    for (let offset = 0; offset < total; offset += 100) {
      const p = await body(`limit=100&offset=${offset}`);
      expect(p.data.total).toBe(total);
      expect(totalHeader(p.res)).toBe(String(total));
      pages.push(...p.data.records);
    }
    expect(pages).toHaveLength(total);
    expect(new Set(pages.map((r) => `${r.applicationId}/${r.type}`)).size).toBe(total);
    expect(pages.slice(0, 200)).toEqual(full.records);
    expect(await walkPages(ctx, '/consent-records', ctx.tokens.diane, 100, total)).toBe(total);
  }, 120_000);

  itDb('AC-S14A-04 an offset past the end is 200, empty, with the body total and the header both the true total', async () => {
    const total = (await body()).data.total;
    await expectPastEnd(ctx, '/consent-records', ctx.tokens.diane, total, 100000);
    await expectPastEnd(ctx, '/consent-records', ctx.tokens.diane, total, total);
  });

  itDb('AC-S14A-05 the total counts the filtered set: revoked, type and both together', async () => {
    const revoked = await body(`status=revoked&limit=2`);
    expect(revoked.data.records).toHaveLength(2);
    expect(revoked.data.records.every((r) => r.status === 'revoked')).toBe(true);
    expect(revoked.data.total).toBe(REVOKED);
    expect(totalHeader(revoked.res)).toBe(String(REVOKED));
    const dp = await body(`type=data_processing&limit=10`);
    expect(dp.data.records.every((r) => r.type === 'data_processing')).toBe(true);
    expect(dp.data.total).toBe(80 + REVOKED);
    expect(totalHeader(dp.res)).toBe(String(80 + REVOKED));
    const both = await body(`type=data_processing&status=revoked&limit=3&offset=3`);
    expect(both.data.records).toHaveLength(REVOKED - 3);
    expect(both.data.total).toBe(REVOKED);
    expect(totalHeader(both.res)).toBe(String(REVOKED));
    const marketing = await body(`type=marketing&limit=1`);
    expect(marketing.data.records).toHaveLength(1);
    expect(marketing.data.total).toBe(MARKETING);
    expect(totalHeader(marketing.res)).toBe(String(MARKETING));
    const none = await body(`status=revoked&type=marketing&limit=5`);
    expect(none.data.records).toEqual([]);
    expect(none.data.total).toBe(0);
    expect(totalHeader(none.res)).toBe('0');
    // a filtered set smaller than the cap pages the same way
    expect(await walkPages(ctx, '/consent-records?status=revoked', ctx.tokens.diane, 2, REVOKED)).toBe(REVOKED);
  }, 60_000);

  itDb('AC-S14A-03 invalid limit and offset are 422 naming the field; invalid filters stay 422; 1, 100 and 0 are accepted', async () => {
    await expectPagingValidation(ctx, '/consent-records', ctx.tokens.diane);
    const bad = await list('status=bogus&limit=5');
    expect(bad.status).toBe(422);
  });

  itDb('AC-S14A-01 the body keeps its fields with no parameters and with them', async () => {
    const plain = await body();
    const paged = await body('limit=3');
    expect(Object.keys(paged.data).sort()).toEqual(Object.keys(plain.data).sort());
    expect(paged.data.records).toHaveLength(3);
    const row = plain.data.records[0];
    expect(row).toMatchObject({ applicationId: expect.any(String), applicantName: expect.any(String), type: expect.any(String), status: expect.any(String), termsVersion: expect.any(String), channel: expect.any(String), changedAt: expect.any(String) });
  });

  itDb('AC-S14A-08 only Compliance reads the records, with paging parameters too: others 403, no token 401', async () => {
    for (const u of ['paolo', 'rina', 'marco', 'ella', 'demo', 'jun', 'celia', 'leo'] as const) {
      for (const qs of ['limit=1', 'limit=100&offset=200', 'status=revoked&limit=1']) {
        const res = await getAs(ctx, withQuery('/consent-records', qs), u);
        expect([u, qs, res.status]).toEqual([u, qs, 403]);
        expect(res.headers['x-total-count']).toBeUndefined();
      }
    }
    expect((await get(ctx, '/consent-records?limit=1', null)).status).toBe(401);
    expect((await get(ctx, '/consent-records?limit=100&offset=200', null)).status).toBe(401);
  });
});
