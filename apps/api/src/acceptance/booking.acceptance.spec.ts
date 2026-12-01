import { randomUUID } from 'node:crypto';
import { SEED_IDS, testing } from '@whitebank/base';
import type { ApplicationDto, HistoryEntryDto, LoanDto } from '@whitebank/core';
import {
  Ctx, MONEY2, OK, PROBLEM, acceptedFixture, acceptedMaria, approve, book, boot, call, cents, countRows, created, historyCount, itDb,
  newApplicant, personaApplicant, prepare, shutdown, statusOf, sumCents,
} from './support';

describe('F1 acceptance: offer, booking and history', () => {
  let ctx: Ctx;
  beforeAll(async () => {
    if (process.env.DATABASE_URL) ctx = await boot();
  });
  afterAll(() => shutdown(ctx));

  const loanOf = async (id: string, user: 'paolo' | 'rina' | 'marco' | 'ella' = 'ella') => call(ctx, 'get', `/applications/${id}/loan`, ctx.tokens[user]);
  const tableCount = async (table: string, id: string) => countRows(ctx, table, id);
  const accountCount = (id: string) => tableCount('sim_loan_accounts', id);

  // ---- AC-F1-18 ----
  itDb('AC-F1-18 an auto-approved application shows its offer and acceptance is recorded as simulated', async () => {
    const app = await created(ctx, await newApplicant(ctx));
    expect(app).toMatchObject({ status: 'Auto-approved', amount: '150000.00', tenorMonths: 24 });
    expect(app.annualRate).toMatch(/^(0\.12(00)?|12(\.00?)?%?)$/);
    const before = Date.now();
    const res = await call(ctx, 'post', `/applications/${app.id}/accept-offer`, ctx.tokens.paolo);
    expect(OK).toContain(res.status);
    const read = (await call(ctx, 'get', `/applications/${app.id}`, ctx.tokens.paolo)).body as ApplicationDto;
    expect(read.status).toBe('Offer accepted');
    expect(read.offerAcceptedBy).toEqual(expect.any(String));
    expect(Date.parse(read.offerAcceptedAt as string)).toBeGreaterThan(before - 60_000);
    expect(read.simulated).toBe(true);
    const row = (await ctx.ds.query(`SELECT offer_accepted_by FROM applications WHERE id = $1`, [app.id]))[0];
    expect(row.offer_accepted_by).toBe('1c000000-0000-4000-8000-000000000001'); // paolo
    const history = (await call(ctx, 'get', `/applications/${app.id}/history`, ctx.tokens.paolo)).body as HistoryEntryDto[];
    expect(history.at(-1)).toMatchObject({ fromStatus: 'Auto-approved', toStatus: 'Offer accepted', actorName: 'Paolo Tan' });
  });

  itDb('AC-F1-18 a Declined or Referred application cannot be accepted (409, nothing changes)', async () => {
    const declined = await created(ctx, await personaApplicant(ctx, 'age19'));
    const referred = await created(ctx, await personaApplicant(ctx, 'referBand'));
    for (const a of [declined, referred]) {
      const before = await historyCount(ctx, a.id);
      const res = await call(ctx, 'post', `/applications/${a.id}/accept-offer`, ctx.tokens.paolo);
      expect(res.status).toBe(409);
      expect(res.headers['content-type']).toMatch(PROBLEM);
      expect(await statusOf(ctx, a.id)).toBe(a.status);
      expect(await historyCount(ctx, a.id)).toBe(before);
    }
  });

  itDb('AC-F1-18 accepting twice is refused (409) and an unknown application is 404', async () => {
    const id = await acceptedMaria(ctx);
    expect((await call(ctx, 'post', `/applications/${id}/accept-offer`, ctx.tokens.paolo)).status).toBe(409);
    expect((await call(ctx, 'post', `/applications/${randomUUID()}/accept-offer`, ctx.tokens.paolo)).status).toBe(404);
  });

  itDb('AC-F1-18 only a loan officer can accept (403 for the others, 401 without a token)', async () => {
    const app = await created(ctx, await newApplicant(ctx));
    for (const u of ['rina', 'marco', 'ella'] as const) expect((await call(ctx, 'post', `/applications/${app.id}/accept-offer`, ctx.tokens[u])).status).toBe(403);
    expect((await call(ctx, 'post', `/applications/${app.id}/accept-offer`)).status).toBe(401);
    expect(await statusOf(ctx, app.id)).toBe('Auto-approved');
  });

  // ---- AC-F1-19 ----
  itDb('AC-F1-19 loan ops prepares a booking: status is Pending booking approval and no loan account exists', async () => {
    const id = await acceptedMaria(ctx);
    const res = await prepare(ctx, id, 'marco');
    expect(OK).toContain(res.status);
    expect(await statusOf(ctx, id)).toBe('Pending booking approval');
    expect(await accountCount(id)).toBe(0);
    expect(await tableCount('sim_disbursements', id)).toBe(0);
    expect((await loanOf(id)).status).toBe(404);
    const row = (await ctx.ds.query(`SELECT prepared_by, status FROM booking_requests WHERE application_id = $1`, [id]))[0];
    expect(row).toMatchObject({ prepared_by: '1c000000-0000-4000-8000-000000000003', status: 'pending' });
  });

  itDb('AC-F1-19 a loan officer or an approver cannot prepare a booking (403, nothing changes), nor without a token (401)', async () => {
    const id = await acceptedMaria(ctx);
    for (const u of ['paolo', 'rina'] as const) expect((await prepare(ctx, id, u)).status).toBe(403);
    expect((await call(ctx, 'post', `/applications/${id}/booking`)).status).toBe(401);
    expect(await statusOf(ctx, id)).toBe('Offer accepted');
    expect(await tableCount('booking_requests', id)).toBe(0);
  });

  itDb('AC-F1-19 preparing for an unknown application is 404', async () => {
    const res = await prepare(ctx, randomUUID());
    expect(res.status).toBe(404);
    expect(res.body.detail).not.toMatch(/^Cannot /); // a missing route also answers 404; this must be the application
  });

  // ---- AC-F1-21 ----
  itDb('AC-F1-21 a different supervisor approves what loan ops prepared', async () => {
    const id = await acceptedMaria(ctx);
    expect(OK).toContain((await prepare(ctx, id, 'marco')).status);
    const res = await approve(ctx, id, `k-${randomUUID()}`, 'ella');
    expect(OK).toContain(res.status);
    expect(await statusOf(ctx, id)).toBe('Booked');
  });

  itDb('AC-F1-21 the preparer cannot approve their own booking: 403 about maker and checker, still pending', async () => {
    const id = await acceptedMaria(ctx);
    expect(OK).toContain((await prepare(ctx, id, 'marco')).status);
    await ctx.ds.query('UPDATE booking_requests SET prepared_by = $1 WHERE application_id = $2', [SEED_IDS.ella, id]); // the supervisor cannot prepare (A-S15A-1): she is stored as the preparer
    const before = await historyCount(ctx, id);
    const res = await approve(ctx, id, `k-${randomUUID()}`, 'ella');
    expect(res.status).toBe(403);
    expect(res.headers['content-type']).toMatch(PROBLEM);
    expect(res.body.detail).toMatch(/maker|checker/i);
    expect(await statusOf(ctx, id)).toBe('Pending booking approval');
    expect(await accountCount(id)).toBe(0);
    expect(await tableCount('sim_disbursements', id)).toBe(0);
    expect(await historyCount(ctx, id)).toBe(before);
  });

  itDb('AC-F1-21 only the supervisor approves: loan ops, officer and approver get 403, no token 401', async () => {
    const id = await acceptedMaria(ctx);
    await prepare(ctx, id, 'marco');
    for (const u of ['marco', 'paolo', 'rina'] as const) {
      expect((await approve(ctx, id, `k-${randomUUID()}`, u)).status).toBe(403);
    }
    expect((await call(ctx, 'post', `/applications/${id}/booking/approve`, undefined, undefined, { 'Idempotency-Key': 'k-x' })).status).toBe(401);
    expect(await statusOf(ctx, id)).toBe('Pending booking approval');
    expect(await accountCount(id)).toBe(0);
  });

  itDb('AC-F1-21 an approval for an application that is not pending is refused with 409 and creates nothing', async () => {
    const id = await acceptedMaria(ctx); // accepted but not prepared
    const res = await approve(ctx, id, `k-${randomUUID()}`);
    expect(res.status).toBe(409);
    expect(await accountCount(id)).toBe(0);
    expect(await statusOf(ctx, id)).toBe('Offer accepted');
  });

  // ---- AC-F1-22 / 23 / 24 / 25 on Maria ----
  describe('Maria booked through the API', () => {
    let id: string;
    let loan: LoanDto;
    beforeAll(async () => {
      if (!process.env.DATABASE_URL) return;
      id = await acceptedMaria(ctx);
      const res = await book(ctx, id, 'k-maria');
      expect(OK).toContain(res.status);
      loan = (await loanOf(id)).body as LoanDto;
    });

    itDb('AC-F1-22 the application is Booked and holds the core account reference; the loan is readable by every case role', async () => {
      expect(await statusOf(ctx, id)).toBe('Booked');
      expect(loan.accountNumber).toEqual(expect.any(String));
      expect(loan.accountNumber.length).toBeGreaterThan(0);
      const ref = (await ctx.ds.query(`SELECT loan_account_number FROM booking_requests WHERE application_id = $1`, [id]))[0];
      expect(ref.loan_account_number).toBe(loan.accountNumber);
      for (const u of ['paolo', 'marco', 'ella'] as const) expect((await loanOf(id, u)).status).toBe(200);
      expect((await call(ctx, 'get', `/applications/${id}/loan`)).status).toBe(401);
      expect((await loanOf(randomUUID())).status).toBe(404);
    });

    itDb('AC-F1-23 Maria\'s schedule: 23 instalments of 7061.02, the last 7061.03, interest 19464.49, total 169464.49', async () => {
      expect(loan.principal).toBe('150000.00');
      expect(loan.tenorMonths).toBe(24);
      expect(loan.schedule).toHaveLength(24);
      for (const row of loan.schedule.slice(0, 23)) expect(row.instalment).toBe('7061.02');
      expect(loan.schedule[23].instalment).toBe('7061.03');
      expect(loan.schedule[23].balance).toBe('0.00');
      expect(loan.totalInterest).toBe('19464.49');
      expect(loan.totalPaid).toBe('169464.49');
      expect(loan.schedule.map((r) => r.number)).toEqual(Array.from({ length: 24 }, (_, i) => i + 1));
    });

    itDb('AC-F1-24 every amount is a two-decimal string, on the wire and as numeric in the database', async () => {
      const app = (await call(ctx, 'get', `/applications/${id}`, ctx.tokens.paolo)).body as ApplicationDto;
      const amounts = [
        app.amount, loan.principal, loan.totalInterest, loan.totalPaid, loan.disbursement.amount,
        ...loan.schedule.flatMap((r) => [r.instalment, r.interest, r.principal, r.balance]),
      ];
      for (const a of amounts) {
        expect(typeof a).toBe('string');
        expect(a).toMatch(MONEY2);
      }
      const cols: { table_name: string; column_name: string; data_type: string }[] = await ctx.ds.query(
        `SELECT table_name, column_name, data_type FROM information_schema.columns
         WHERE (table_name, column_name) IN (('applications','amount'),('sim_loan_accounts','principal'),('sim_loan_accounts','total_interest'),
           ('sim_loan_accounts','total_paid'),('sim_schedule_rows','instalment'),('sim_schedule_rows','interest'),
           ('sim_schedule_rows','principal'),('sim_schedule_rows','balance'),('sim_disbursements','amount'))`,
      );
      expect(cols).toHaveLength(9);
      for (const c of cols) expect(c.data_type).toBe('numeric');
    });

    itDb('AC-F1-25 the application, decision record, loan, schedule and disbursement agree on amount and application id', async () => {
      const app = (await call(ctx, 'get', `/applications/${id}`, ctx.tokens.paolo)).body as ApplicationDto;
      expect(app.amount).toBe('150000.00');
      const decision = (await ctx.ds.query(`SELECT inputs->'application'->>'amount' AS amount FROM decision_records WHERE application_id = $1`, [id]))[0];
      expect(decision.amount).toBe('150000.00');
      expect(loan.principal).toBe('150000.00');
      expect(loan.disbursement.amount).toBe('150000.00');
      expect(sumCents(loan.schedule.map((r) => r.principal))).toBe(cents('150000.00'));
      const acct = await ctx.ds.query(`SELECT principal::text AS p, account_number FROM sim_loan_accounts WHERE application_id = $1`, [id]);
      const disb = await ctx.ds.query(`SELECT amount::text AS a, account_number FROM sim_disbursements WHERE application_id = $1`, [id]);
      expect(acct).toHaveLength(1);
      expect(disb).toHaveLength(1);
      expect(acct[0].p).toBe('150000.00');
      expect(disb[0].a).toBe('150000.00');
      expect(disb[0].account_number).toBe(acct[0].account_number);
    });

    itDb('AC-F1-25 the disbursement and the loan are labelled simulated', async () => {
      expect(loan.simulated).toBe(true);
      expect(loan.disbursement.simulated).toBe(true);
    });
  });

  // ---- AC-F1-23 other amounts and tenors, AC-F1-24 cents ----
  describe.each([
    ['20000.00', 6],
    ['500000.00', 60],
    ['99999.99', 37],
    ['20000.10', 7],
  ] as const)('AC-F1-23 loan of %s over %i months', (amount, tenor) => {
    itDb('AC-F1-23 the schedule reconciles to the centavo and ends at a zero balance', async () => {
      const id = await acceptedFixture(ctx, amount, tenor);
      expect(OK).toContain((await book(ctx, id)).status);
      const res = await loanOf(id);
      expect(res.status).toBe(200);
      const loan = res.body as LoanDto;
      expect(loan.principal).toBe(amount);
      expect(loan.schedule).toHaveLength(tenor);
      const instalments = sumCents(loan.schedule.map((r) => r.instalment));
      const interest = sumCents(loan.schedule.map((r) => r.interest));
      expect(instalments).toBe(cents(amount) + interest);
      expect(interest).toBe(cents(loan.totalInterest));
      expect(instalments).toBe(cents(loan.totalPaid));
      expect(sumCents(loan.schedule.map((r) => r.principal))).toBe(cents(amount));
      expect(loan.schedule[tenor - 1].balance).toBe('0.00');
      for (const row of loan.schedule) {
        expect(cents(row.instalment)).toBe(cents(row.principal) + cents(row.interest));
        for (const v of Object.values({ a: row.instalment, b: row.interest, c: row.principal, d: row.balance })) expect(v).toMatch(MONEY2);
      }
      // the last instalment absorbs the residual: it differs from the level instalment by only a few centavos
      const diff = cents(loan.schedule[tenor - 1].instalment) - cents(loan.schedule[0].instalment);
      expect(diff >= -100n && diff <= 100n).toBe(true);
    });
  });

  // ---- AC-F1-26 ----
  itDb('AC-F1-26 repeating the approval with the same key returns the original result and creates nothing new', async () => {
    const id = await acceptedMaria(ctx);
    await prepare(ctx, id);
    const first = await approve(ctx, id, 'k-replay-1');
    expect(OK).toContain(first.status);
    const history = await historyCount(ctx, id);
    const again = await approve(ctx, id, 'k-replay-1');
    expect(OK).toContain(again.status);
    expect(again.body).toEqual(first.body);
    expect(await accountCount(id)).toBe(1);
    expect(await tableCount('sim_disbursements', id)).toBe(1);
    expect(await historyCount(ctx, id)).toBe(history);
    expect(await statusOf(ctx, id)).toBe('Booked');
  });

  itDb('AC-S3B-04 the replay carries the offered amount and tenor', async () => {
    const id = await acceptedFixture(ctx, '120000.00', 36);
    await prepare(ctx, id);
    const first = await approve(ctx, id, 'k-terms-1');
    expect(OK).toContain(first.status);
    const again = await approve(ctx, id, 'k-terms-1');
    expect(again.body).toEqual(first.body);
    expect(again.body).toMatchObject({ principal: '120000.00', tenorMonths: 36 });
    expect(await accountCount(id)).toBe(1);
    expect(await tableCount('sim_disbursements', id)).toBe(1);
  });

  itDb('AC-F1-26 ten simultaneous identical approvals book exactly once and all get the same result', async () => {
    const id = await acceptedMaria(ctx);
    await prepare(ctx, id);
    const key = `k-parallel-${randomUUID()}`;
    const results = await Promise.all(Array.from({ length: 10 }, () => approve(ctx, id, key)));
    for (const r of results) expect(OK).toContain(r.status);
    for (const r of results) expect(r.body).toEqual(results[0].body);
    expect(await accountCount(id)).toBe(1);
    expect(await tableCount('sim_disbursements', id)).toBe(1);
    const rows = await ctx.ds.query(`SELECT count(*)::int AS n FROM sim_schedule_rows WHERE account_id IN (SELECT id FROM sim_loan_accounts WHERE application_id = $1)`, [id]);
    expect(rows[0].n).toBe(24);
    expect(await statusOf(ctx, id)).toBe('Booked');
    const booked = (await call(ctx, 'get', `/applications/${id}/history`, ctx.tokens.ella)).body as HistoryEntryDto[];
    expect(booked.filter((e) => e.toStatus === 'Booked')).toHaveLength(1);
  });

  itDb('AC-F1-26 a key already used for another application is refused and the second application gets nothing', async () => {
    const first = await acceptedMaria(ctx);
    const second = await acceptedMaria(ctx);
    await prepare(ctx, first);
    await prepare(ctx, second);
    expect(OK).toContain((await approve(ctx, first, 'k-shared')).status);
    const res = await approve(ctx, second, 'k-shared');
    expect(res.status).toBe(409);
    expect(res.headers['content-type']).toMatch(PROBLEM);
    expect(await accountCount(second)).toBe(0);
    expect(await tableCount('sim_disbursements', second)).toBe(0);
    expect(await statusOf(ctx, second)).toBe('Pending booking approval');
  });

  itDb('AC-F1-26 an approval without an idempotency key is rejected with 422 and nothing changes', async () => {
    const id = await acceptedMaria(ctx);
    await prepare(ctx, id);
    const res = await approve(ctx, id, undefined);
    expect(res.status).toBe(422);
    expect(await statusOf(ctx, id)).toBe('Pending booking approval');
    expect(await accountCount(id)).toBe(0);
  });

  itDb('AC-F1-26 a wrong role replaying the key gets 403 and cannot read the original result', async () => {
    const id = await acceptedMaria(ctx);
    await prepare(ctx, id);
    expect(OK).toContain((await approve(ctx, id, 'k-role')).status);
    const res = await approve(ctx, id, 'k-role', 'paolo');
    expect(res.status).toBe(403);
    expect(await accountCount(id)).toBe(1);
  });

  // ---- AC-F1-28 ----
  itDb('AC-F1-28 the whole journey is in the history in order, with actor, action, time and before/after status', async () => {
    const id = await acceptedMaria(ctx);
    await book(ctx, id);
    const res = await call(ctx, 'get', `/applications/${id}/history`, ctx.tokens.marco);
    expect(res.status).toBe(200);
    const h = res.body as HistoryEntryDto[];
    expect(h.map((e) => e.toStatus)).toEqual(['Submitted', 'Auto-approved', 'Offer accepted', 'Pending booking approval', 'Booked']);
    expect(h[0].fromStatus).toBeNull();
    for (let i = 1; i < h.length; i++) {
      expect(h[i].fromStatus).toBe(h[i - 1].toStatus);
      expect(Date.parse(h[i].createdAt)).toBeGreaterThanOrEqual(Date.parse(h[i - 1].createdAt));
    }
    for (const e of h) {
      expect(e.actorName.length).toBeGreaterThan(0);
      expect(e.action.length).toBeGreaterThan(0);
      expect(Number.isNaN(Date.parse(e.createdAt))).toBe(false);
    }
    expect(h.map((e) => e.actorName)).toEqual(expect.arrayContaining(['Paolo Tan', 'Marco Bautista', 'Ella Reyes']));
    expect(h[1].actorType).toBe('system');
  });

  itDb('AC-F1-28 history is refused without a token, to loan ops before the offer is accepted, and unknown ids are 404', async () => {
    const app = await created(ctx, await newApplicant(ctx));
    expect((await call(ctx, 'get', `/applications/${app.id}/history`)).status).toBe(401);
    expect((await call(ctx, 'get', `/applications/${app.id}/history`, ctx.tokens.marco)).status).toBe(403);
    expect((await call(ctx, 'get', `/applications/${randomUUID()}/history`, ctx.tokens.paolo)).status).toBe(404);
  });

  itDb('AC-F1-28 no endpoint edits or deletes a history entry', async () => {
    const id = await acceptedMaria(ctx);
    const before = (await call(ctx, 'get', `/applications/${id}/history`, ctx.tokens.paolo)).body;
    for (const method of ['put', 'patch', 'delete'] as const) {
      for (const path of [`/applications/${id}/history`, `/applications/${id}/history/${before[0].id}`]) {
        const res = await call(ctx, method, path, ctx.tokens.paolo, method === 'delete' ? undefined : { action: 'tampered' });
        expect(res.status).toBeGreaterThanOrEqual(400);
        expect(res.status).toBeLessThan(500);
      }
    }
    expect((await call(ctx, 'get', `/applications/${id}/history`, ctx.tokens.paolo)).body).toEqual(before);
  });

  itDb('AC-F1-28 the database refuses to update or delete a history entry', async () => {
    const id = await acceptedMaria(ctx);
    const first = (await ctx.ds.query(`SELECT id FROM case_history WHERE application_id = $1 ORDER BY id LIMIT 1`, [id]))[0].id;
    await expect(ctx.ds.query(`UPDATE case_history SET action = 'tampered' WHERE id = $1`, [first])).rejects.toThrow();
    await expect(ctx.ds.query(`DELETE FROM case_history WHERE id = $1`, [first])).rejects.toThrow();
    const row = (await ctx.ds.query(`SELECT action FROM case_history WHERE id = $1`, [first]))[0];
    expect(row.action).not.toBe('tampered');
  });

  itDb('AC-F1-28 a refused action leaves no history entry', async () => {
    const id = await testing.createApplicationInStatus(ctx.ds, { status: 'Referred', applicantId: await newApplicant(ctx) });
    const before = await historyCount(ctx, id);
    expect((await call(ctx, 'post', `/applications/${id}/accept-offer`, ctx.tokens.paolo)).status).toBe(409);
    expect((await prepare(ctx, id, 'marco')).status).toBeGreaterThanOrEqual(403); // not visible to loan ops: 403
    expect(await historyCount(ctx, id)).toBe(before);
  });
});
