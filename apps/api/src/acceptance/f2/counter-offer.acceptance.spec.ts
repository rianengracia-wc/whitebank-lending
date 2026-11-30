import { randomUUID } from 'node:crypto';
import type { LoanDto } from '@whitebank/core';
import { SEED_IDS } from '@whitebank/base';
import {
  Ctx, MONEY2, OK, PROBLEM, approve, approveCase, boot, call, countRows, fixture, itDb, joelReferred, prepare, recBody, recommend, shutdown, statusOf,
  sumCents,
} from './f2-support';

describe('F2 acceptance: booking on the counter-offer', () => {
  let ctx: Ctx;
  beforeAll(async () => {
    if (process.env.DATABASE_URL) ctx = await boot();
  });
  afterAll(() => shutdown(ctx));

  const scheduleRows = async (id: string) =>
    (await ctx.ds.query(`SELECT count(*)::int AS n FROM sim_schedule_rows WHERE account_id IN (SELECT id FROM sim_loan_accounts WHERE application_id = $1)`, [id]))[0].n as number;

  /** Joel through the API up to an accepted counter-offer of 120,000.00 over 36 months (request 200,000.00). */
  async function joelAccepted(): Promise<string> {
    const app = await joelReferred(ctx);
    expect(OK).toContain((await recommend(ctx, app.id, recBody())).status);
    expect(OK).toContain((await approveCase(ctx, app.id)).status);
    expect(OK).toContain((await call(ctx, 'post', `/applications/${app.id}/accept-offer`, ctx.tokens.paolo)).status);
    return app.id;
  }

  itDb('AC-F2-19 the loan is booked on the approved terms: principal 120000.00, 36 months, 36 schedule rows, nothing uses 200000.00', async () => {
    const id = await joelAccepted();
    expect(OK).toContain((await prepare(ctx, id)).status);
    const res = await approve(ctx, id, `k-${randomUUID()}`);
    expect(OK).toContain(res.status);
    expect(await statusOf(ctx, id)).toBe('Booked');
    const loan = (await call(ctx, 'get', `/applications/${id}/loan`, ctx.tokens.ella)).body as LoanDto;
    expect(loan).toMatchObject({ principal: '120000.00', tenorMonths: 36 });
    expect(loan.schedule).toHaveLength(36);
    expect(loan.disbursement.amount).toBe('120000.00');
    expect(sumCents(loan.schedule.map((r) => r.principal))).toBe(12000000n);
    expect(loan.schedule.at(-1)?.balance).toBe('0.00');
    for (const r of loan.schedule) expect(r.instalment).toMatch(MONEY2);
    expect(JSON.stringify(loan)).not.toContain('200000.00');
    expect(await scheduleRows(id)).toBe(36);
    const acc = await ctx.ds.query(`SELECT principal::text, tenor_months FROM sim_loan_accounts WHERE application_id = $1`, [id]);
    expect(acc).toEqual([{ principal: '120000.00', tenor_months: 36 }]);
    expect((await ctx.ds.query(`SELECT amount::text FROM sim_disbursements WHERE application_id = $1`, [id]))).toEqual([{ amount: '120000.00' }]);
  });

  itDb('AC-F2-19 booking is refused (409) for an Approved case that has not been accepted, and creates nothing', async () => {
    const id = await fixture(ctx, 'Approved');
    expect((await prepare(ctx, id)).status).toBe(409);
    expect(await countRows(ctx, 'sim_loan_accounts', id)).toBe(0);
  });

  itDb('AC-F2-19 a case approved as requested books on the requested terms (200000.00 over 36)', async () => {
    const app = await joelReferred(ctx);
    await recommend(ctx, app.id, { decision: 'approve', reasonCode: 'OV_RELATIONSHIP', rationale: 'Established relationship with the bank' });
    await approveCase(ctx, app.id);
    await call(ctx, 'post', `/applications/${app.id}/accept-offer`, ctx.tokens.paolo);
    await prepare(ctx, app.id);
    expect(OK).toContain((await approve(ctx, app.id, `k-${randomUUID()}`)).status);
    const loan = (await call(ctx, 'get', `/applications/${app.id}/loan`, ctx.tokens.ella)).body as LoanDto;
    expect(loan).toMatchObject({ principal: '200000.00', tenorMonths: 36 });
  });

  itDb('AC-F2-20 maker-checker: the preparer cannot approve (403), the officer and approver cannot prepare (403), no token 401', async () => {
    const id = await joelAccepted();
    for (const u of ['paolo', 'rina'] as const) expect((await prepare(ctx, id, u)).status).toBe(403);
    expect((await call(ctx, 'post', `/applications/${id}/booking`)).status).toBe(401);
    expect(OK).toContain((await prepare(ctx, id, 'marco')).status);
    await ctx.ds.query('UPDATE booking_requests SET prepared_by = $1 WHERE application_id = $2', [SEED_IDS.ella, id]); // the supervisor cannot prepare (A-S15A-1): she is stored as the preparer
    const res = await approve(ctx, id, `k-${randomUUID()}`, 'ella');
    expect(res.status).toBe(403);
    expect(res.headers['content-type']).toMatch(PROBLEM);
    expect(res.body.detail).toMatch(/maker|checker/i);
    expect(await statusOf(ctx, id)).toBe('Pending booking approval');
    expect(await countRows(ctx, 'sim_loan_accounts', id)).toBe(0);
  });

  itDb('AC-F2-20 a repeat with the same key answers the same and creates nothing new; another key is 409', async () => {
    const id = await joelAccepted();
    await prepare(ctx, id);
    const key = `k-${randomUUID()}`;
    const first = await approve(ctx, id, key);
    expect(OK).toContain(first.status);
    const replay = await approve(ctx, id, key);
    expect(replay.status).toBe(first.status);
    expect(replay.body).toEqual(first.body);
    const other = await approve(ctx, id, `k-${randomUUID()}`);
    expect(other.status).toBe(409);
    expect(await countRows(ctx, 'sim_loan_accounts', id)).toBe(1);
    expect(await countRows(ctx, 'sim_disbursements', id)).toBe(1);
    expect(await scheduleRows(id)).toBe(36);
  });

  itDb('AC-F2-20 parallel identical approvals leave exactly one account, one disbursement and 36 schedule rows', async () => {
    const id = await joelAccepted();
    await prepare(ctx, id);
    const key = `k-${randomUUID()}`;
    const results = await Promise.all(Array.from({ length: 5 }, () => approve(ctx, id, key)));
    for (const r of results) expect([...OK, 409]).toContain(r.status);
    expect(results.some((r) => OK.includes(r.status))).toBe(true);
    expect(await countRows(ctx, 'sim_loan_accounts', id)).toBe(1);
    expect(await countRows(ctx, 'sim_disbursements', id)).toBe(1);
    expect(await scheduleRows(id)).toBe(36);
    expect(await statusOf(ctx, id)).toBe('Booked');
  });

  itDb('AC-F2-20 approving without an Idempotency-Key is refused and nothing is booked', async () => {
    const id = await joelAccepted();
    await prepare(ctx, id);
    const res = await approve(ctx, id, undefined, 'ella');
    expect([400, 422]).toContain(res.status);
    expect(await countRows(ctx, 'sim_loan_accounts', id)).toBe(0);
  });
});
