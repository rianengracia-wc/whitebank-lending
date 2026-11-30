/**
 * S14a independent acceptance: GET /applications paging, visibility and the status filter.
 * AC-S14A-01 to 06 and 08 for this route. Written from docs/acceptance/s14a-list-pagination.md only.
 */
import { PROBLEM, S8bCtx, boot8b, expectPagingValidation, expectPastEnd, fieldsOf, fixtures, get, getAs, isSorted, itDb, limitOne, readUnpaged, rowsOf, setCreatedAt, shutdown, totalHeader, walkPages, withQuery } from './s14a-support';

describe('S14a independent acceptance: applications list', () => {
  let ctx: S8bCtx;
  const ids: Record<string, string[]> = {};
  let all = 0;

  beforeAll(async () => {
    ctx = await boot8b();
    ids.auto = await fixtures(ctx, 'Auto-approved', 18);
    ids.accepted = await fixtures(ctx, 'Offer accepted', 12);
    ids.recommended = await fixtures(ctx, 'Recommended', 8);
    ids.approved = await fixtures(ctx, 'Approved', 2);
    ids.referred = await fixtures(ctx, 'Referred', 6);
    ids.escalated = await fixtures(ctx, 'Declined', 3, { escalated: true });
    ids.declined = await fixtures(ctx, 'Declined', 2);
    ids.failed = await fixtures(ctx, 'Booking failed', 3);
    ids.pending = await fixtures(ctx, 'Pending booking approval', 3);
    const every = Object.values(ids).flat();
    all = every.length;
    // rows that share the sort value: three creation times across 57 rows
    for (let g = 0; g < 3; g++) await setCreatedAt(ctx, every.filter((_, i) => i % 3 === g), `2026-03-0${g + 1}T09:00:00.000Z`);
  }, 300_000);
  afterAll(() => shutdown(ctx));

  const officer = (qs = '') => getAs(ctx, withQuery('/applications', qs), 'paolo');

  itDb('AC-S14A-01 with no parameters the loan officer gets the whole array, newest first, and X-Total-Count equals its length', async () => {
    const res = await officer();
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body)).toBe(true);
    expect(res.body).toHaveLength(all);
    expect(totalHeader(res)).toBe(String(all));
    expect(isSorted((res.body as { createdAt: string }[]).map((a) => a.createdAt), 'desc')).toBe(true);
    expect(res.body[0]).toMatchObject({ id: expect.any(String), status: expect.any(String), amount: expect.stringMatching(/^\d+\.\d{2}$/) });
  });

  itDb('AC-S14A-01 the header counts what the approver may see: the cases with a recommendation, not the window', async () => {
    const full = await readUnpaged(ctx, '/applications', ctx.tokens.rina);
    const visible = new Set([...ids.recommended, ...ids.approved]);
    expect(full.length).toBeGreaterThanOrEqual(ids.recommended.length);
    expect(full.every((a) => visible.has(a.id as string))).toBe(true);
    for (const id of ids.recommended) expect(full.some((a) => a.id === id)).toBe(true);
    const res = await getAs(ctx, '/applications?limit=5', 'rina');
    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(5);
    expect(totalHeader(res)).toBe(String(full.length));
    expect(full.length).toBeGreaterThan(5);
  });

  itDb('AC-S14A-02 three pages of ten and a walk of every page return each row once, in the order of the unpaged list, with equal creation times', async () => {
    const unpaged = (await officer()).body as { id: string }[];
    const pages: { id: string }[] = [];
    for (const offset of [0, 10, 20]) {
      const res = await officer(`limit=10&offset=${offset}`);
      expect(res.status).toBe(200);
      expect(res.body).toHaveLength(10);
      pages.push(...res.body);
    }
    expect(new Set(pages.map((a) => a.id)).size).toBe(30);
    expect(pages.map((a) => a.id)).toEqual(unpaged.slice(0, 30).map((a) => a.id));
    // several rows share one createdAt, so the id tiebreak is what keeps the walk exact
    const times = unpaged.map((a) => (a as unknown as { createdAt: string }).createdAt);
    expect(new Set(times).size).toBeLessThan(unpaged.length);
    expect(await walkPages(ctx, '/applications', ctx.tokens.paolo, 10, all)).toBe(all);
    expect(await walkPages(ctx, '/applications', ctx.tokens.paolo, 7, all)).toBe(all);
    expect(await walkPages(ctx, '/applications', ctx.tokens.paolo, 100, all)).toBe(all);
    const noLimit = await officer('offset=50');
    expect(noLimit.body.map((a: { id: string }) => a.id)).toEqual(unpaged.slice(50).map((a) => a.id));
    expect(totalHeader(noLimit)).toBe(String(all));
  }, 120_000);

  itDb('AC-S14A-03 invalid limit and offset are 422 problem+json naming the field; 1, 100 and 0 are accepted', async () => {
    await expectPagingValidation(ctx, '/applications', ctx.tokens.paolo);
    await limitOne(ctx, '/applications', ctx.tokens.paolo);
  });

  itDb('AC-S14A-04 an offset past the end is 200, empty, with the true total', async () => {
    await expectPastEnd(ctx, '/applications', ctx.tokens.paolo, all);
    await expectPastEnd(ctx, '/applications', ctx.tokens.rina, ids.recommended.length + ids.approved.length);
  });

  itDb('AC-S14A-05 the total follows the role: the approver and Compliance see fewer rows than the loan officer, on every page', async () => {
    const compliance = await readUnpaged(ctx, '/applications', ctx.tokens.diane);
    expect(compliance.map((a) => a.id).sort()).toEqual([...ids.escalated].sort());
    const res = await getAs(ctx, '/applications?limit=2&offset=1', 'diane');
    expect(res.body).toHaveLength(2);
    expect(totalHeader(res)).toBe('3');
    const own = new Set(ids.escalated);
    for (const offset of [0, 2]) {
      const page = await getAs(ctx, `/applications?limit=2&offset=${offset}`, 'diane');
      expect(rowsOf(page.body).every((a) => own.has(a.id as string))).toBe(true);
    }
    const officerTotal = Number(totalHeader(await officer('limit=1')));
    expect(officerTotal).toBe(all);
  });

  itDb('AC-S14A-06 status keeps only that status, composes with paging: the last two of twelve', async () => {
    const res = await officer('status=Offer%20accepted&limit=5&offset=10');
    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(2);
    expect(totalHeader(res)).toBe('12');
    expect(res.body.every((a: { status: string }) => a.status === 'Offer accepted')).toBe(true);
    const whole = await officer('status=Offer%20accepted');
    expect(whole.body).toHaveLength(12);
    expect(totalHeader(whole)).toBe('12');
    const firstPages = [...(await officer('status=Offer%20accepted&limit=5&offset=0')).body, ...(await officer('status=Offer%20accepted&limit=5&offset=5')).body, ...res.body];
    expect(firstPages.map((a: { id: string }) => a.id)).toEqual(whole.body.map((a: { id: string }) => a.id));
    expect(new Set(firstPages.map((a: { id: string }) => a.id)).size).toBe(12);
    expect(await walkPages(ctx, '/applications?status=Auto-approved', ctx.tokens.paolo, 5, 18)).toBe(18);
  }, 60_000);

  itDb('AC-S14A-06 status composes with the role visibility: it never widens it', async () => {
    const approverAuto = await getAs(ctx, '/applications?status=Auto-approved', 'rina');
    expect(approverAuto.status).toBe(200);
    expect(approverAuto.body).toEqual([]);
    expect(totalHeader(approverAuto)).toBe('0');
    const approverRec = await getAs(ctx, '/applications?status=Recommended&limit=3', 'rina');
    expect(approverRec.body).toHaveLength(3);
    expect(totalHeader(approverRec)).toBe('8');
    const complianceDeclined = await getAs(ctx, '/applications?status=Declined', 'diane');
    expect(complianceDeclined.body).toHaveLength(3);
    expect(totalHeader(complianceDeclined)).toBe('3');
    expect(Number(totalHeader(await officer('status=Declined')))).toBe(5);
    const none = await officer('status=Withdrawn');
    expect(none.body).toEqual([]);
    expect(totalHeader(none)).toBe('0');
  });

  itDb('AC-S14A-06 an unknown status is 422 problem+json naming status, with or without paging', async () => {
    for (const qs of ['status=Archived', 'status=Archived&limit=5&offset=0', 'status=booked']) {
      const res = await officer(qs);
      expect([qs, res.status]).toEqual([qs, 422]);
      expect(res.headers['content-type']).toMatch(PROBLEM);
      expect(fieldsOf(res.body)).toContain('status');
    }
  });

  itDb('AC-S14A-08 paging and status never change who may call: wrong role 403, no token 401', async () => {
    for (const u of ['demo', 'jun', 'celia', 'leo'] as const) {
      for (const qs of ['limit=1', 'limit=1&offset=0&status=Booked', 'status=Booked']) {
        const res = await getAs(ctx, withQuery('/applications', qs), u);
        expect([u, qs, res.status]).toEqual([u, qs, 403]);
        expect(res.headers['x-total-count']).toBeUndefined();
      }
    }
    for (const qs of ['limit=1', 'limit=1&offset=0&status=Booked']) {
      expect((await get(ctx, withQuery('/applications', qs), null)).status).toBe(401);
    }
  });
});
