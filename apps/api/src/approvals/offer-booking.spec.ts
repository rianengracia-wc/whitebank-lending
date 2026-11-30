import { SEED_IDS, buildSchedule, testing } from '@whitebank/base';
import { approve, boot, call, countRows, itDb, newApplicant, prepare, shutdown, statusOf, type Ctx } from '../acceptance/support';

describe('accepting and booking an approved offer (tasks 4.4, 4.5)', () => {
  let ctx: Ctx;
  beforeAll(async () => {
    if (!process.env.DATABASE_URL) return;
    ctx = await boot();
  });
  afterAll(() => shutdown(ctx));

  type Status = NonNullable<Parameters<typeof testing.createApplicationInStatus>[1]>['status'];
  const make = async (status: Status) =>
    testing.createApplicationInStatus(ctx.ds, { status, amount: '200000.00', tenorMonths: 36, applicantId: await newApplicant(ctx) });
  const accept = (id: string, who: 'paolo' | 'marco' = 'paolo') => call(ctx, 'post', `/applications/${id}/accept-offer`, ctx.tokens[who]);

  itDb('AC-F2-18 an approved case is accepted with the simulated signature and returns the offer beside the request', async () => {
    const id = await make('Approved');
    const res = await accept(id);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ status: 'Offer accepted', amount: '200000.00', tenorMonths: 36, offer: { amount: '120000.00', tenorMonths: 36, annualRate: '0.1200' }, offerAcceptedBy: expect.any(String) });
    const h = (await call(ctx, 'get', `/applications/${id}/history`, ctx.tokens.paolo)).body.pop();
    expect(h).toMatchObject({ action: 'accept_offer', fromStatus: 'Approved', toStatus: 'Offer accepted', simulated: true });
  });

  itDb('AC-F2-18 Referred, Recommended, Escalated and Declined cases cannot be accepted (409) and loan ops cannot accept (403)', async () => {
    for (const status of ['Referred', 'Recommended', 'Escalated', 'Declined'] as const) {
      const id = await make(status);
      expect((await accept(id)).status).toBe(409);
      expect(await statusOf(ctx, id)).toBe(status);
    }
    expect((await accept(await make('Approved'), 'marco')).status).toBe(403);
  });

  itDb('AC-F2-19 the loan is booked on the offered terms: 120000.00 over 36 months, never the request', async () => {
    const id = await make('Approved');
    await accept(id);
    expect((await prepare(ctx, id)).status).toBe(201);
    const res = await approve(ctx, id, 'f2-19-key');
    expect(res.status).toBe(200);
    const loan = res.body;
    expect(loan).toMatchObject({ principal: '120000.00', tenorMonths: 36, disbursement: { amount: '120000.00' } });
    const expected = buildSchedule('120000.00', loan.annualRate, 36);
    expect(loan.schedule).toHaveLength(36);
    expect(loan.schedule.map((r: { instalment: string; interest: string; principal: string; balance: string }) => [r.instalment, r.interest, r.principal, r.balance])).toEqual(
      expected.rows.map((r) => [r.instalment, r.interest, r.principal, r.balance]),
    );
    expect(loan.totalInterest).toBe(expected.totalInterest);
    expect(JSON.stringify(loan)).not.toContain('200000.00');
    const [acc] = await ctx.ds.query(`SELECT principal, tenor_months FROM sim_loan_accounts WHERE application_id = $1`, [id]);
    expect(acc).toEqual({ principal: '120000.00', tenor_months: 36 });
    expect(await statusOf(ctx, id)).toBe('Booked');
  });

  itDb('AC-F2-20 maker-checker, idempotent repeat, another key 409 and ten simultaneous approvals book once', async () => {
    const id = await make('Approved');
    await accept(id);
    const own = await make('Approved');
    await accept(own);
    await prepare(ctx, own, 'marco');
    await ctx.ds.query('UPDATE booking_requests SET prepared_by = $1 WHERE application_id = $2', [SEED_IDS.ella, own]); // the supervisor cannot prepare (A-S15A-1): she is stored as the preparer
    expect((await approve(ctx, own, 'k-maker', 'ella')).status).toBe(403);
    expect(await statusOf(ctx, own)).toBe('Pending booking approval');
    await prepare(ctx, id);
    const results = await Promise.all(Array.from({ length: 10 }, () => approve(ctx, id, 'f2-20-key')));
    expect(results.map((r) => r.status)).toEqual(Array(10).fill(200));
    expect(new Set(results.map((r) => JSON.stringify(r.body))).size).toBe(1);
    expect((await approve(ctx, id, 'f2-20-key')).body.accountNumber).toBe(results[0].body.accountNumber);
    expect((await approve(ctx, id, 'another-key')).status).toBe(409);
    expect(await countRows(ctx, 'sim_loan_accounts', id)).toBe(1);
    expect(await countRows(ctx, 'sim_disbursements', id)).toBe(1);
    const [sum] = await ctx.ds.query(
      `SELECT count(*)::int AS n, sum(principal)::text AS p FROM sim_schedule_rows WHERE account_id IN (SELECT id FROM sim_loan_accounts WHERE application_id = $1)`,
      [id],
    );
    expect(sum).toEqual({ n: 36, p: '120000.00' });
  });
});
