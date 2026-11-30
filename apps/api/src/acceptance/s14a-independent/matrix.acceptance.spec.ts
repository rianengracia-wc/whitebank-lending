/**
 * S14a independent acceptance: one check over all nine paged routes (validation, access) and the short routes that
 * stay unpaged. AC-S14A-03, 08 and 24. Written from docs/acceptance/s14a-list-pagination.md only.
 */
import { call, created, OK } from '../support';
import {
  ALL_TOKEN_NAMES, PAGE_ROUTES, PROBLEM, ROUTE_ACCESS, S8bCtx, boot8b, expectPagingValidation, fieldsOf, get, getAs, itDb, newApplicant, shutdown, tokenOf, totalHeader, withQuery,
} from './s14a-support';

describe('S14a independent acceptance: the nine paged routes and the short routes', () => {
  let ctx: S8bCtx;
  let caseId: string;

  beforeAll(async () => {
    ctx = await boot8b();
    const app = await created(ctx, await newApplicant(ctx));
    caseId = app.id;
    expect(OK).toContain((await call(ctx, 'post', `/applications/${caseId}/accept-offer`, ctx.tokens.paolo)).status);
  }, 120_000);
  afterAll(() => shutdown(ctx));

  it('AC-S14A-08 the route table covers every paged route and every seeded user', () => {
    expect(Object.keys(ROUTE_ACCESS).sort()).toEqual([...PAGE_ROUTES].sort());
    for (const route of PAGE_ROUTES) {
      const { allowed, denied } = ROUTE_ACCESS[route];
      expect(new Set([...denied, allowed]).size).toBe(denied.length + 1);
    }
  });

  for (const route of PAGE_ROUTES) {
    itDb(`AC-S14A-03 ${route}: invalid limit and offset are 422 problem+json naming the field; 1, 100 and 0 are accepted`, async () => {
      await expectPagingValidation(ctx, route, tokenOf(ctx, ROUTE_ACCESS[route].allowed));
    });

    itDb(`AC-S14A-08 ${route}: every other role is 403 and no token is 401, with paging parameters`, async () => {
      for (const u of ROUTE_ACCESS[route].denied) {
        for (const qs of ['limit=1', 'limit=100&offset=0', 'offset=1']) {
          const res = await getAs(ctx, withQuery(route, qs), u);
          expect([route, u, qs, res.status]).toEqual([route, u, qs, 403]);
          expect(res.headers['x-total-count']).toBeUndefined();
        }
      }
      for (const qs of ['limit=1', 'limit=100&offset=0', 'offset=1']) {
        const res = await get(ctx, withQuery(route, qs), null);
        expect([route, qs, res.status]).toEqual([route, qs, 401]);
        expect(res.headers['x-total-count']).toBeUndefined();
      }
    });

    itDb(`AC-S14A-08 ${route}: invalid paging from a role that may not read it is still refused with 403, not 422`, async () => {
      const denied = ROUTE_ACCESS[route].denied[0];
      const res = await getAs(ctx, withQuery(route, 'limit=0'), denied);
      expect([route, denied, res.status]).toEqual([route, denied, 403]);
      expect((await get(ctx, withQuery(route, 'limit=0'), null)).status).toBe(401);
    });
  }

  itDb('AC-S14A-08 no seeded user is missing from the access tables', () => {
    const named = new Set(Object.values(ROUTE_ACCESS).flatMap((a) => [a.allowed, ...a.denied]));
    for (const u of ALL_TOKEN_NAMES) expect([u, named.has(u)]).toEqual([u, true]);
  });

  describe('AC-S14A-24 short routes ignore limit and send no X-Total-Count', () => {
    const SHORT = (): { path: string; user: Parameters<typeof getAs>[2]; many: boolean }[] => [
      { path: '/applicants', user: 'paolo', many: true },
      { path: '/products', user: 'paolo', many: false },
      { path: '/override-reasons', user: 'paolo', many: false },
      { path: '/rulesets', user: 'celia', many: true },
      { path: '/rulesets/approvers', user: 'celia', many: false },
      { path: `/applications/${caseId}/history`, user: 'paolo', many: true },
      { path: `/applications/${caseId}/consents`, user: 'paolo', many: false },
      { path: `/applications/${caseId}/documents`, user: 'paolo', many: false },
      { path: '/queues/booking-reconciliation', user: 'ella', many: false },
    ];

    itDb('AC-S14A-24 applicants, products, override reasons, rule-set versions, approvers, a case history, consents, documents and reconciliation answer the whole list for limit=1', async () => {
      for (const s of SHORT()) {
        const plain = await getAs(ctx, s.path, s.user);
        expect([s.path, plain.status]).toEqual([s.path, 200]);
        expect([s.path, plain.headers['x-total-count']]).toEqual([s.path, undefined]);
        for (const qs of ['limit=1']) {
          const res = await getAs(ctx, withQuery(s.path, qs), s.user);
          expect([s.path, qs, res.status]).toEqual([s.path, qs, 200]);
          expect([s.path, qs, res.headers['x-total-count']]).toEqual([s.path, qs, undefined]);
          // a report stamps the time it was made: that is the one field allowed to differ
          const same = (b: unknown) => (Array.isArray(b) ? b : { ...(b as object), generatedAt: undefined });
          expect(same(res.body)).toEqual(same(plain.body));
        }
        if (s.many) expect([s.path, Array.isArray(plain.body) ? plain.body.length > 1 : true]).toEqual([s.path, true]);
      }
    });

    itDb('AC-S14A-24 the short routes keep their access rules with limit=1', async () => {
      expect((await getAs(ctx, '/applicants?limit=1', 'rina')).status).toBe(403);
      expect((await get(ctx, '/applicants?limit=1', null)).status).toBe(401);
      expect((await getAs(ctx, '/rulesets?limit=1', 'paolo')).status).toBe(403);
      expect((await get(ctx, '/rulesets?limit=1', null)).status).toBe(401);
      expect((await getAs(ctx, `/applications/${caseId}/history?limit=1`, 'demo')).status).toBe(403);
      expect((await get(ctx, `/applications/${caseId}/history?limit=1`, null)).status).toBe(401);
    });
  });

  itDb('AC-S14A-03 the problem body names the field in errors and carries a readable detail', async () => {
    const res = await getAs(ctx, '/applications?limit=101', 'paolo');
    expect(res.status).toBe(422);
    expect(res.headers['content-type']).toMatch(PROBLEM);
    expect(fieldsOf(res.body)).toContain('limit');
    expect(res.body.detail).toEqual(expect.any(String));
    expect(totalHeader(res)).toBeUndefined();
  });
});
