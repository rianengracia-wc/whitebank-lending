/**
 * S8b independent acceptance: booked loans in the delinquency feed. AC-S8B-01 to 09 and 15 (case side). Everything is SIMULATED.
 * Written from docs/acceptance/s8b-booked-loans-collections.md only.
 */
import { MONDAY_10 } from '../s8a/s8a-support';
import {
  PROBLEM, S8bCtx, TODAY, bookJoel, bookMaria, boot8b, call, caseByAccount, count, daysBefore, detail, expected, itDb, loadFeed, logContact, mark, queue, resetB,
  setDay, shutdown, fmt, cents,
} from './s8b-support';
import { setSwitch } from '../../test-utils';

type Row = { id: string; accountNumber: string; borrowerName: string; daysPastDue: number; bucket: string; overdueAmount: string; outstandingBalance: string; [k: string]: unknown };

describe('S8b acceptance: booked loans reach collections', () => {
  let ctx: S8bCtx;
  beforeAll(async () => {
    if (process.env.DATABASE_URL) ctx = await boot8b();
  });
  beforeEach(async () => {
    if (ctx) await resetB(ctx);
  });
  afterAll(() => shutdown(ctx as never));

  const markOk = async (account: string, installment: number, daysPastDue?: number) => {
    const res = await mark(ctx, account, daysPastDue === undefined ? { installment } : { installment, daysPastDue }, ctx.tokens.demo);
    expect(res.status).toBe(201);
    return res;
  };

  itDb('AC-S8B-01 a booked loan of Maria (F1) and of Joel (F2) marked missed is fed as source booked and gets one case; an unmarked booked loan gets none', async () => {
    const maria = await bookMaria(ctx);
    const joel = await bookJoel(ctx);
    const unmarked = await bookMaria(ctx);
    await markOk(maria.accountNumber, 1, 35);
    await markOk(joel.accountNumber, 3, 10);
    const res = await loadFeed(ctx);
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ opened: 6, simulated: true }); // four seeded + two booked
    const items = (await queue(ctx)).items as Row[];
    expect(items).toHaveLength(6);
    expect(items.find((c) => c.accountNumber === unmarked.accountNumber)).toBeUndefined();
    const m = items.find((c) => c.accountNumber === maria.accountNumber);
    expect(m).toMatchObject({
      borrowerName: 'Maria Santos', daysPastDue: 35, bucket: '31-60', source: 'booked', applicationId: maria.applicationId, simulated: true,
      overdueAmount: expected(maria.loan, [1]).overdue,
      outstandingBalance: maria.loan.principal,
    });
    const j = items.find((c) => c.accountNumber === joel.accountNumber);
    expect(j).toMatchObject({
      borrowerName: 'Joel Reyes', daysPastDue: 10, bucket: '1-30', source: 'booked', applicationId: joel.applicationId,
      overdueAmount: expected(joel.loan, [3]).overdue, outstandingBalance: expected(joel.loan, [3]).outstanding,
    });
    expect(await count(ctx, 'collection_cases')).toBe(6);
  });

  itDb('AC-S8B-01 a booked loan with no missed installment is not in the feed: a load opens only the four seeded cases', async () => {
    await bookMaria(ctx);
    const res = await loadFeed(ctx);
    expect(res.body).toMatchObject({ opened: 4 });
    expect((await queue(ctx)).items).toHaveLength(4);
  });

  itDb('AC-S8B-02 figures are exact decimal strings from the core schedule: two missed give the sum, the last installment carries its own amount, outstanding is the balance before the earliest', async () => {
    const a = await bookMaria(ctx);
    const b = await bookMaria(ctx);
    const c = await bookJoel(ctx);
    await markOk(a.accountNumber, 2, 65);
    await markOk(a.accountNumber, 3, 35);
    const last = await markOk(b.accountNumber, 24, 3);
    await markOk(b.accountNumber, 23, 4);
    await markOk(c.accountNumber, 1, 2);
    expect(last.body.amount).toBe('7061.03'); // the last installment differs by a centavo
    await loadFeed(ctx);
    const rows = await Promise.all([a, b, c].map((l) => caseByAccount(ctx, l.accountNumber)));
    const wants = [expected(a.loan, [2, 3]), expected(b.loan, [23, 24]), expected(c.loan, [1])];
    expect(wants[0].overdue).toBe('14122.04'); // 2 x 7061.02
    expect(wants[1].overdue).toBe('14122.05'); // 7061.02 + 7061.03
    wants.forEach((w, i) => {
      expect(rows[i]).toMatchObject({ overdueAmount: w.overdue, outstandingBalance: w.outstanding });
      expect(rows[i]?.overdueAmount).toMatch(/^\d+\.\d{2}$/);
      expect(rows[i]?.outstandingBalance).toMatch(/^\d+\.\d{2}$/);
    });
    expect(rows[2]?.outstandingBalance).toBe(c.loan.principal);
    expect(rows[0]?.missedInstallments).toEqual([
      expect.objectContaining({ number: 2, amount: '7061.02', dueDate: daysBefore(TODAY, 65) }),
      expect.objectContaining({ number: 3, amount: '7061.02', dueDate: daysBefore(TODAY, 35) }),
    ]);
    expect(rows[1]?.daysPastDue).toBe(4); // from the earliest due date
  });

  itDb('AC-S8B-03 the booked case ages one day per load and changes bucket on the edge day, keeping its contact log and promise', async () => {
    const loans = [await bookMaria(ctx), await bookMaria(ctx), await bookMaria(ctx)];
    const edges = [30, 60, 90];
    for (const [i, l] of loans.entries()) await markOk(l.accountNumber, 1, edges[i]);
    await loadFeed(ctx);
    const first = (await caseByAccount(ctx, loans[0].accountNumber)) as Row;
    expect(first).toMatchObject({ daysPastDue: 30, bucket: '1-30' });
    expect(await caseByAccount(ctx, loans[1].accountNumber)).toMatchObject({ daysPastDue: 60, bucket: '31-60' });
    expect(await caseByAccount(ctx, loans[2].accountNumber)).toMatchObject({ daysPastDue: 90, bucket: '61-90' });
    expect((await logContact(ctx, first.id, { channel: 'call', outcome: 'promise_to_pay', promiseAmount: '5000.00', promiseDate: '2026-12-05' })).status).toBe(201);
    setDay(ctx, '2026-12-01');
    expect((await loadFeed(ctx)).status).toBe(201);
    const after = await Promise.all(loans.map((l) => caseByAccount(ctx, l.accountNumber)));
    expect(after.map((c) => [c?.daysPastDue, c?.bucket])).toEqual([[31, '31-60'], [61, '61-90'], [91, '90+']]);
    expect(after[0]?.id).toBe(first.id);
    const d = await detail(ctx, first.id);
    expect(d.contacts).toHaveLength(1);
    expect(d.promises).toHaveLength(1);
    expect(d.promises[0]).toMatchObject({ status: 'open', amount: '5000.00' });
    expect(await count(ctx, 'collection_cases')).toBe(7);
    expect(MONDAY_10).toContain('2026-11-30');
  });

  itDb('AC-S8B-04 seeded loans are unchanged and booked and seeded cases share the queue, the overview and the bucket filter', async () => {
    const maria = await bookMaria(ctx);
    await markOk(maria.accountNumber, 1, 40); // 31-60, the same bucket as Teresa (34 days)
    await loadFeed(ctx);
    const items = (await queue(ctx)).items as Row[];
    expect(items).toHaveLength(5);
    const teresa = items.find((c) => c.borrowerName === 'Teresa Villanueva');
    expect(teresa).toMatchObject({
      accountNumber: 'SIM-D-0002', daysPastDue: 34, bucket: '31-60', overdueAmount: '8400.50', outstandingBalance: '48000.00', source: 'seed', applicationId: null, missedInstallments: [],
    });
    for (const n of ['0001', '0002', '0003', '0004']) {
      expect(items.find((c) => c.accountNumber === `SIM-D-${n}`)).toMatchObject({ source: 'seed', applicationId: null, missedInstallments: [] });
    }
    const band = (await queue(ctx, '31-60')).items as Row[];
    expect(band.map((c) => c.accountNumber).sort()).toEqual(['SIM-D-0002', maria.accountNumber].sort());
    const ov = (await call(ctx, 'get', '/collections/overview', ctx.tokens.jun)).body;
    expect(ov.buckets.reduce((n: number, b: { cases: number }) => n + b.cases, 0)).toBe(5);
    const b3160 = ov.buckets.find((b: { bucket: string }) => b.bucket === '31-60');
    expect(b3160.cases).toBe(2);
    expect(b3160.overdueTotal).toBe(fmt(cents('8400.50') + cents(expected(maria.loan, [1]).overdue)));
  });

  itDb('AC-S8B-05 two loads at once on a fresh booked mark open exactly one case and one opened history entry', async () => {
    const maria = await bookMaria(ctx);
    await markOk(maria.accountNumber, 1, 35);
    await Promise.all([loadFeed(ctx), loadFeed(ctx)]);
    const [{ n }] = await ctx.ds.query(`SELECT count(*)::int AS n FROM collection_cases WHERE account_number = $1`, [maria.accountNumber]);
    expect(n).toBe(1);
    const c = (await caseByAccount(ctx, maria.accountNumber)) as Row;
    const opened = ((await detail(ctx, c.id)).history as { kind: string }[]).filter((h) => h.kind === 'opened');
    expect(opened).toHaveLength(1);
  });

  itDb('AC-S8B-05 loading twice, or twice at once, leaves one case per booked loan; a second missed installment refreshes it and adds no case', async () => {
    const maria = await bookMaria(ctx);
    await markOk(maria.accountNumber, 1, 35);
    await loadFeed(ctx);
    await loadFeed(ctx);
    const both = await Promise.all([loadFeed(ctx), loadFeed(ctx)]);
    expect(both.map((r) => r.status).every((s) => s === 201 || s === 409)).toBe(true);
    const n = async () => (await ctx.ds.query(`SELECT count(*)::int AS n FROM collection_cases WHERE account_number = $1`, [maria.accountNumber]))[0].n;
    expect(await n()).toBe(1);
    expect(await count(ctx, 'collection_cases')).toBe(5);
    const before = (await caseByAccount(ctx, maria.accountNumber)) as Row;
    await markOk(maria.accountNumber, 2, 5);
    await loadFeed(ctx);
    expect(await n()).toBe(1);
    const after = (await caseByAccount(ctx, maria.accountNumber)) as Row;
    expect(after.id).toBe(before.id);
    expect(after).toMatchObject({ daysPastDue: 35, overdueAmount: expected(maria.loan, [1, 2]).overdue, outstandingBalance: maria.loan.principal });
    expect((after.missedInstallments as { number: number }[]).map((m) => m.number)).toEqual([1, 2]);
  });

  itDb('AC-S8B-06 with the feed switch in outage or malformed mode a load answers 503 FEED_UNAVAILABLE and changes nothing; the next load after it clears opens the case', async () => {
    const maria = await bookMaria(ctx);
    await markOk(maria.accountNumber, 1, 35);
    for (const mode of ['outage', 'malformed']) {
      expect((await setSwitch(ctx.app, 'delinquency_feed', mode)).status).toBe(200);
      const res = await loadFeed(ctx);
      expect(res.status).toBe(503);
      expect(res.headers['content-type']).toMatch(PROBLEM);
      expect(res.body).toMatchObject({ code: 'FEED_UNAVAILABLE' });
      expect(await count(ctx, 'collection_cases')).toBe(0);
      expect(await count(ctx, 'collection_case_history')).toBe(0);
    }
    await setSwitch(ctx.app, 'delinquency_feed', 'off');
    expect((await loadFeed(ctx)).status).toBe(201);
    expect(await caseByAccount(ctx, maria.accountNumber)).toMatchObject({ source: 'booked' });
  });

  itDb('AC-S8B-07 a booked case stores and returns the application id and account number; the Collections role cannot read the application, a loan officer can', async () => {
    const maria = await bookMaria(ctx);
    await markOk(maria.accountNumber, 2, 20);
    await loadFeed(ctx);
    const row = (await caseByAccount(ctx, maria.accountNumber)) as Row;
    const d = await detail(ctx, row.id);
    expect(d).toMatchObject({
      accountNumber: maria.accountNumber, source: 'booked', applicationId: maria.applicationId, simulated: true,
      missedInstallments: [{ number: 2, dueDate: daysBefore(TODAY, 20), amount: maria.loan.schedule[1].instalment }],
    });
    const stored = await ctx.ds.query(`SELECT application_id FROM collection_cases WHERE id = $1`, [row.id]);
    expect(stored[0].application_id).toBe(maria.applicationId);
    expect((await call(ctx, 'get', `/applications/${maria.applicationId}`, ctx.tokens.jun)).status).toBe(403); // AC-S8A-19 unchanged
    expect((await call(ctx, 'get', `/applications/${maria.applicationId}`, ctx.tokens.paolo)).status).toBe(200);
  });

  itDb('AC-S8B-08 queue rows show the source for both kinds; seeded rows have no application, booked rows always have one', async () => {
    const joel = await bookJoel(ctx);
    await markOk(joel.accountNumber, 1, 12);
    await loadFeed(ctx);
    const items = (await queue(ctx)).items as Row[];
    expect(items.map((c) => c.source).sort()).toEqual(['booked', 'seed', 'seed', 'seed', 'seed']);
    for (const c of items) {
      if (c.source === 'booked') expect(c.applicationId).toEqual(expect.any(String));
      else expect(c.applicationId).toBeNull();
    }
  });

  itDb('AC-S8B-09 the opened entry records source, application id and missed numbers; a mark while the case exists adds an installment_missed entry and keeps history append-only', async () => {
    const maria = await bookMaria(ctx);
    await markOk(maria.accountNumber, 1, 35);
    expect(await count(ctx, 'collection_case_history')).toBe(0); // a mark without a case writes no history
    await loadFeed(ctx);
    const row = (await caseByAccount(ctx, maria.accountNumber)) as Row;
    const opened = (await detail(ctx, row.id)).history.find((h: { kind: string }) => h.kind === 'opened');
    expect(opened).toMatchObject({ simulated: true, detail: { accountNumber: maria.accountNumber, bucket: '31-60', daysPastDue: 35, source: 'booked', applicationId: maria.applicationId, missedInstallments: [1] } });
    expect(['system', 'user']).toContain(opened.actorType);
    const before = (await detail(ctx, row.id)).history.length;
    const res = await markOk(maria.accountNumber, 2, 5);
    const history = (await detail(ctx, row.id)).history as { kind: string; actorType: string; actorName: string; detail: unknown; simulated: boolean }[];
    expect(history).toHaveLength(before + 1);
    const entry = history.find((h) => h.kind === 'installment_missed');
    expect(entry).toMatchObject({ actorType: 'user', actorName: 'Demo Operator', simulated: true, detail: { installment: 2, dueDate: res.body.dueDate, amount: res.body.amount } });
    expect(history.find((h) => h.kind === 'opened')).toMatchObject(opened);
    await expect(ctx.ds.query(`UPDATE collection_case_history SET kind = 'x'`)).rejects.toThrow();
    await expect(ctx.ds.query(`DELETE FROM collection_case_history`)).rejects.toThrow();
  });

  itDb('AC-S8B-15 the case, its history and every missed installment answer is labelled simulated', async () => {
    const maria = await bookMaria(ctx);
    await markOk(maria.accountNumber, 1, 35);
    await loadFeed(ctx);
    const q = await queue(ctx);
    expect(q.simulated).toBe(true);
    for (const c of q.items) expect(c.simulated).toBe(true);
    const row = (await caseByAccount(ctx, maria.accountNumber)) as Row;
    await markOk(maria.accountNumber, 2, 5);
    const d = await detail(ctx, row.id);
    expect(d.simulated).toBe(true);
    expect(d.history.length).toBeGreaterThanOrEqual(2);
    for (const h of d.history) expect(h.simulated).toBe(true);
  });
});
