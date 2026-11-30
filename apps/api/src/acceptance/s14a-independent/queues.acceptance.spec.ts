/**
 * S14a independent acceptance: the four staff queues (referral, approval, Booking failed, Compliance).
 * AC-S14A-01 to 05 and 08. Written from docs/acceptance/s14a-list-pagination.md only.
 */
import { S8bCtx, TokenName, boot8b, expectPagingValidation, expectPastEnd, fixtures, get, getAs, isSorted, itDb, limitOne, readUnpaged, rowsOf, setUpdatedAt, shutdown, tokenOf, totalHeader, walkPages, withQuery } from './s14a-support';

interface QueueCase {
  path: string;
  name: string;
  user: TokenName;
  denied: TokenName[];
  total: number;
}

describe('S14a independent acceptance: queues', () => {
  let ctx: S8bCtx;
  const N = 12;
  let referred: string[];
  let recommended: string[];
  let failed: string[];

  beforeAll(async () => {
    ctx = await boot8b();
    referred = await fixtures(ctx, 'Referred', N);
    recommended = await fixtures(ctx, 'Recommended', N);
    failed = await fixtures(ctx, 'Booking failed', N);
    await fixtures(ctx, 'Declined', N, { escalated: true });
    // rows that are not in any queue, so a total that counts them is wrong
    await fixtures(ctx, 'Declined', 2);
    await fixtures(ctx, 'Pending booking approval', 3);
    await fixtures(ctx, 'Auto-approved', 3);
    // equal sort values: four referred at the same moment, five recommended updated together, five failed at the same attempt time
    await ctx.ds.transaction(async (m) => {
      await m.query(`ALTER TABLE case_history DISABLE TRIGGER USER`);
      await m.query(`UPDATE case_history SET created_at = $2 WHERE to_status = 'Referred' AND application_id = ANY($1)`, [referred.slice(2, 6), '2026-04-01T08:00:00.000Z']);
      await m.query(`ALTER TABLE case_history ENABLE TRIGGER USER`);
    });
    await setUpdatedAt(ctx, recommended.slice(3, 8), '2026-04-02T08:00:00.000Z');
    await ctx.ds.query(`UPDATE booking_requests SET last_attempt_at = $2 WHERE application_id = ANY($1)`, [failed.slice(0, 5), '2026-04-03T08:00:00.000Z']);
  }, 300_000);
  afterAll(() => shutdown(ctx));

  const CASES: QueueCase[] = [
    { path: '/queues/referral', name: 'referral queue', user: 'paolo', denied: ['rina', 'marco', 'ella', 'diane', 'demo', 'jun', 'celia', 'leo'], total: N },
    { path: '/queues/approval', name: 'approval queue', user: 'rina', denied: ['paolo', 'marco', 'ella', 'diane', 'demo', 'jun', 'celia', 'leo'], total: N },
    { path: '/queues/booking-failed', name: 'Booking failed queue', user: 'marco', denied: ['paolo', 'rina', 'diane', 'demo', 'jun', 'celia', 'leo'], total: N },
    { path: '/queues/compliance', name: 'Compliance queue', user: 'diane', denied: ['paolo', 'rina', 'marco', 'ella', 'demo', 'jun', 'celia', 'leo'], total: N },
  ];

  for (const q of CASES) {
    describe(q.name, () => {
      itDb(`AC-S14A-01 ${q.name}: no parameters gives the whole array and X-Total-Count equal to its length`, async () => {
        const res = await getAs(ctx, q.path, q.user);
        expect(res.status).toBe(200);
        expect(Array.isArray(res.body)).toBe(true);
        expect(res.body).toHaveLength(q.total);
        expect(totalHeader(res)).toBe(String(q.total));
      });

      itDb(`AC-S14A-02 ${q.name}: every page of 5, 7 and 100 holds each row once in the unpaged order, including rows with equal sort values`, async () => {
        const token = tokenOf(ctx, q.user);
        for (const limit of [5, 7, 100]) expect(await walkPages(ctx, q.path, token, limit, q.total)).toBe(q.total);
      }, 60_000);

      itDb(`AC-S14A-03 ${q.name}: invalid limit and offset are 422 naming the field; 1, 100 and 0 are accepted`, async () => {
        const token = tokenOf(ctx, q.user);
        await expectPagingValidation(ctx, q.path, token);
        await limitOne(ctx, q.path, token);
      });

      itDb(`AC-S14A-04 ${q.name}: an offset past the end is 200, empty, with the true total`, async () => {
        const token = tokenOf(ctx, q.user);
        await expectPastEnd(ctx, q.path, token, q.total);
        await expectPastEnd(ctx, q.path, token, q.total, q.total);
      });

      itDb(`AC-S14A-08 ${q.name}: a wrong role is 403 and no token is 401 even with paging parameters`, async () => {
        for (const u of q.denied) {
          for (const qs of ['limit=1', 'limit=1&offset=0', 'offset=5']) {
            const res = await getAs(ctx, withQuery(q.path, qs), u);
            expect([u, qs, res.status]).toEqual([u, qs, 403]);
            expect(res.headers['x-total-count']).toBeUndefined();
          }
        }
        expect((await get(ctx, withQuery(q.path, 'limit=1'), null)).status).toBe(401);
        expect((await get(ctx, withQuery(q.path, 'limit=1&offset=0'), null)).status).toBe(401);
      });
    });
  }

  itDb('AC-S14A-05 each queue total counts only the cases that belong in it: other statuses and non-escalated declines are left out', async () => {
    expect(Number(totalHeader(await getAs(ctx, '/queues/referral?limit=3', 'paolo')))).toBe(N);
    expect(Number(totalHeader(await getAs(ctx, '/queues/approval?limit=3', 'rina')))).toBe(N);
    expect(Number(totalHeader(await getAs(ctx, '/queues/booking-failed?limit=3', 'marco')))).toBe(N);
    expect(Number(totalHeader(await getAs(ctx, '/queues/compliance?limit=3', 'diane')))).toBe(N);
    const supervisor = await getAs(ctx, '/queues/booking-failed?limit=3', 'ella');
    expect(supervisor.status).toBe(200);
    expect(rowsOf(supervisor.body)).toHaveLength(3);
    expect(totalHeader(supervisor)).toBe(String(N));
  });

  itDb('AC-S14A-02 the referral queue stays oldest referred first across pages', async () => {
    const rows = await readUnpaged(ctx, '/queues/referral', ctx.tokens.paolo, N);
    const referredAt = rows.map((r) => r.referredAt as string).filter((v) => v !== null);
    expect(isSorted(referredAt, 'asc')).toBe(true);
    const pages: unknown[] = [];
    for (const offset of [0, 5, 10]) pages.push(...rowsOf((await getAs(ctx, `/queues/referral?limit=5&offset=${offset}`, 'paolo')).body));
    expect(pages).toEqual(rows);
  });

  itDb('AC-S14A-05 a queue read by a role with a narrower view never returns a row from another role queue on any page', async () => {
    const supervisorRows = await readUnpaged(ctx, '/queues/booking-failed', ctx.tokens.ella, N);
    expect(supervisorRows.every((r) => failed.includes((r.applicationId ?? r.id) as string))).toBe(true);
    const approverRows = await readUnpaged(ctx, '/queues/approval', ctx.tokens.rina, N);
    expect(approverRows.every((r) => recommended.includes((r.applicationId ?? r.id) as string))).toBe(true);
    const officerRows = await readUnpaged(ctx, '/queues/referral', ctx.tokens.paolo, N);
    expect(officerRows.every((r) => referred.includes((r.applicationId ?? r.id) as string))).toBe(true);
  });
});
