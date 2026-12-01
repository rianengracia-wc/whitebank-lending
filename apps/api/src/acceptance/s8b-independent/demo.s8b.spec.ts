/**
 * S8b independent acceptance: the demo operator's booked-loan routes. AC-S8B-10 to 15, 17 and 18.
 * Written from docs/acceptance/s8b-booked-loans-collections.md only.
 */
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { ROLE_ACTIONS } from '@whitebank/core';
import { AppModule, configureApp } from '../../app.module';
import { signIn, testAppOptions } from '../../test-utils';
import {
  PROBLEM, S8bCtx, TODAY, bookMaria, boot8b, call, daysBefore, fieldsOf, itDb, listBooked, loadFeed, mark, missedCount, resetB, shutdown,
} from './s8b-support';

const F1_TABLES = ['applications', 'case_history', 'booking_requests', 'sim_loan_accounts', 'sim_schedule_rows', 'sim_disbursements'];

describe('S8b acceptance: demo operator marks installments missed', () => {
  let ctx: S8bCtx;
  beforeAll(async () => {
    if (process.env.DATABASE_URL) ctx = await boot8b();
  });
  beforeEach(async () => {
    if (ctx) await resetB(ctx);
  });
  afterAll(() => shutdown(ctx as never));

  const snapshot = async () => {
    const out: Record<string, string[]> = {};
    for (const t of F1_TABLES) out[t] = (await ctx.ds.query(`SELECT to_jsonb(x)::text AS j FROM ${t} x ORDER BY 1`)).map((r: { j: string }) => r.j);
    return out;
  };

  itDb('AC-S8B-10 the demo operator marks installment 1 missed 35 days ago: 201, simulated, the due date and the schedule amount, and F1 data is untouched', async () => {
    const maria = await bookMaria(ctx);
    const before = await snapshot();
    const res = await mark(ctx, maria.accountNumber, { installment: 1, daysPastDue: 35 }, ctx.tokens.demo);
    expect(res.status).toBe(201);
    expect(res.body).toEqual({
      simulated: true, accountNumber: maria.accountNumber, installment: 1, daysPastDue: 35, dueDate: daysBefore(TODAY, 35), amount: maria.loan.schedule[0].instalment,
    });
    expect(await missedCount(ctx, maria.accountNumber)).toBe(1);
    expect(await snapshot()).toEqual(before);
  });

  itDb('AC-S8B-10 days past due defaults to 1', async () => {
    const maria = await bookMaria(ctx);
    const res = await mark(ctx, maria.accountNumber, { installment: 2 }, ctx.tokens.demo);
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ installment: 2, daysPastDue: 1, dueDate: daysBefore(TODAY, 1), amount: maria.loan.schedule[1].instalment, simulated: true });
  });

  itDb('AC-S8B-11 only the demo operator may use the two routes: every other role gets 403, no token 401, nothing changes', async () => {
    const maria = await bookMaria(ctx);
    const tokens = [ctx.tokens.jun, ctx.tokens.paolo, ctx.tokens.rina, ctx.tokens.marco, ctx.tokens.ella, ctx.tokens.diane, ctx.extra.celia, ctx.extra.leo];
    expect(new Set(tokens).size).toBe(8);
    for (const t of tokens) {
      expect((await mark(ctx, maria.accountNumber, { installment: 1, daysPastDue: 5 }, t)).status).toBe(403);
      expect((await listBooked(ctx, t)).status).toBe(403);
    }
    const noToken = await mark(ctx, maria.accountNumber, { installment: 1, daysPastDue: 5 }, null);
    expect(noToken.status).toBe(401);
    expect((await listBooked(ctx, null)).status).toBe(401);
    expect(await missedCount(ctx, null)).toBe(0);
    // the demo operator reads the list and marks
    const list = await listBooked(ctx, ctx.tokens.demo);
    expect(list.status).toBe(200);
    expect((list.body.items as { accountNumber: string }[]).map((i) => i.accountNumber)).toContain(maria.accountNumber);
  });

  itDb('AC-S8B-11 with demo mode off even the demo operator gets 403 on both routes and nothing is stored', async () => {
    const maria = await bookMaria(ctx);
    const url = process.env.DATABASE_URL as string;
    const moduleRef = await Test.createTestingModule({ imports: [AppModule.register({ ...testAppOptions(url), demoMode: false })] }).compile();
    const off = moduleRef.createNestApplication();
    configureApp(off);
    await off.init();
    try {
      for (let i = 0; i < 100 && (await request(off.getHttpServer()).get('/health')).status !== 200; i++) await new Promise((r) => setTimeout(r, 100));
      const t = await signIn(off, 'demo');
      const post = await request(off.getHttpServer()).post(`/dev/booked-loans/${maria.accountNumber}/missed-installments`).set('Authorization', `Bearer ${t}`).send({ installment: 1, daysPastDue: 5 });
      const get = await request(off.getHttpServer()).get('/dev/booked-loans').set('Authorization', `Bearer ${t}`);
      expect([post.status, get.status]).toEqual([403, 403]);
      expect(await missedCount(ctx, null)).toBe(0);
    } finally {
      await off.close();
    }
  });

  itDb('AC-S8B-12 invalid installment, days past due, unknown account and a duplicate are refused and store nothing', async () => {
    const maria = await bookMaria(ctx);
    const a = maria.accountNumber;
    for (const installment of [0, 1.5, 25, 'abc', -1]) {
      const res = await mark(ctx, a, { installment, daysPastDue: 5 }, ctx.tokens.demo);
      expect([installment, res.status]).toEqual([installment, 422]);
      expect(res.headers['content-type']).toMatch(PROBLEM);
      expect(fieldsOf(res.body)).toContain('installment');
    }
    const noInstallment = await mark(ctx, a, { daysPastDue: 5 }, ctx.tokens.demo);
    expect(noInstallment.status).toBe(422);
    for (const daysPastDue of [0, 366, 1.5, 'x']) {
      const res = await mark(ctx, a, { installment: 1, daysPastDue }, ctx.tokens.demo);
      expect([daysPastDue, res.status]).toEqual([daysPastDue, 422]);
      expect(fieldsOf(res.body)).toContain('daysPastDue');
    }
    const unknown = await mark(ctx, 'SIM-0000000000', { installment: 1, daysPastDue: 5 }, ctx.tokens.demo);
    expect(unknown.status).toBe(404);
    expect(unknown.headers['content-type']).toMatch(PROBLEM);
    expect(await missedCount(ctx, null)).toBe(0);
    // both edges are accepted: tenor, 1 and 365
    expect((await mark(ctx, a, { installment: 24, daysPastDue: 365 }, ctx.tokens.demo)).status).toBe(201);
    expect((await mark(ctx, a, { installment: 1, daysPastDue: 1 }, ctx.tokens.demo)).status).toBe(201);
    expect(await missedCount(ctx, a)).toBe(2);
    const dup = await mark(ctx, a, { installment: 24, daysPastDue: 3 }, ctx.tokens.demo);
    expect(dup.status).toBe(409);
    expect(dup.headers['content-type']).toMatch(PROBLEM);
    expect(dup.body).toMatchObject({ code: 'INSTALLMENT_ALREADY_MISSED' });
    expect(await missedCount(ctx, a)).toBe(2);
    const stored = await ctx.ds.query(`SELECT due_date::text AS d FROM sim_missed_installments WHERE account_number = $1 AND installment = 24`, [a]);
    expect(stored[0].d).toBe(daysBefore(TODAY, 365)); // the refused duplicate did not overwrite it
  });

  itDb('AC-S8B-13 two simultaneous marks of the same installment give one 201, one 409 and one stored row', async () => {
    const maria = await bookMaria(ctx);
    const res = await Promise.all([1, 2].map(() => mark(ctx, maria.accountNumber, { installment: 3, daysPastDue: 9 }, ctx.tokens.demo)));
    expect(res.map((r) => r.status).sort()).toEqual([201, 409]);
    expect(await missedCount(ctx, maria.accountNumber)).toBe(1);
  });

  itDb('AC-S8B-14 a stored mark cannot be edited or deleted: no route exists and the database refuses the statement', async () => {
    const maria = await bookMaria(ctx);
    expect((await mark(ctx, maria.accountNumber, { installment: 1, daysPastDue: 9 }, ctx.tokens.demo)).status).toBe(201);
    const base = `/dev/booked-loans/${maria.accountNumber}/missed-installments`;
    for (const method of ['put', 'patch', 'delete'] as const) {
      for (const path of [base, `${base}/1`, `/dev/booked-loans/${maria.accountNumber}`]) {
        const res = await call(ctx, method, path, ctx.tokens.demo, method === 'delete' ? undefined : { installment: 1, daysPastDue: 2 });
        expect([path, method, [404, 405].includes(res.status)]).toEqual([path, method, true]);
      }
    }
    expect(await missedCount(ctx, maria.accountNumber)).toBe(1);
    await expect(ctx.ds.query(`UPDATE sim_missed_installments SET amount = 1.00`)).rejects.toThrow();
    await expect(ctx.ds.query(`DELETE FROM sim_missed_installments`)).rejects.toThrow();
    expect(await missedCount(ctx, maria.accountNumber)).toBe(1);
  });

  itDb('AC-S8B-15 the booked-loan list and the mark answer say simulated, on the answer and on every item', async () => {
    const maria = await bookMaria(ctx);
    const posted = await mark(ctx, maria.accountNumber, { installment: 1, daysPastDue: 4 }, ctx.tokens.demo);
    expect(posted.body.simulated).toBe(true);
    const list = await listBooked(ctx, ctx.tokens.demo);
    expect(list.body.simulated).toBe(true);
    const item = (list.body.items as Record<string, unknown>[]).find((i) => i.accountNumber === maria.accountNumber);
    expect(item).toEqual({ simulated: true, accountNumber: maria.accountNumber, applicationId: maria.applicationId, borrowerName: 'Maria Santos', tenorMonths: 24, missedInstallments: [1] });
  });

  itDb('AC-S8B-17 neither the borrower name nor a note reaches the application logs when a booked case is loaded or marked', async () => {
    const maria = await bookMaria(ctx);
    const logged: string[] = [];
    const out = jest.spyOn(process.stdout, 'write').mockImplementation((c: unknown) => (logged.push(String(c)), true));
    const err = jest.spyOn(process.stderr, 'write').mockImplementation((c: unknown) => (logged.push(String(c)), true));
    const log = jest.spyOn(console, 'log').mockImplementation((...a: unknown[]) => void logged.push(a.join(' ')));
    try {
      expect((await mark(ctx, maria.accountNumber, { installment: 1, daysPastDue: 35 }, ctx.tokens.demo)).status).toBe(201);
      expect((await loadFeed(ctx)).status).toBe(201);
      expect((await mark(ctx, maria.accountNumber, { installment: 2, daysPastDue: 5 }, ctx.tokens.demo)).status).toBe(201);
    } finally {
      out.mockRestore();
      err.mockRestore();
      log.mockRestore();
    }
    const all = logged.join('\n');
    expect(all).not.toMatch(/Maria|Santos/);
    expect(all).not.toContain(ctx.tokens.demo);
  });

  itDb('AC-S8B-18 the permission table of every existing role is exactly what it was, except the supervisor no longer prepares a booking (S15a)', () => {
    expect(ROLE_ACTIONS).toEqual({
      loan_officer: ['create_application', 'accept_offer', 'view_all_applications', 'recommend', 'view_referral_queue', 'close_case', 'grant_consent', 'revoke_consent', 'view_documents', 'upload_document', 'review_document'],
      approver: ['view_recommended_applications', 'decide_referral', 'view_approval_queue', 'view_documents'],
      loan_ops: ['prepare_booking', 'view_accepted_applications', 'retry_booking', 'view_booking_failed_queue', 'view_documents'],
      loan_ops_supervisor: ['approve_booking', 'view_accepted_applications', 'view_booking_failed_queue', 'view_reports', 'view_documents'],
      compliance: ['view_compliance_queue', 'view_compliance_detail'],
      demo_operator: ['control_simulators'],
      credit_risk_manager: ['manage_rulesets'],
      tenant_admin: ['manage_rulesets'],
      collections: ['work_collections'],
    });
  });

  itDb('AC-S8B-18 the existing sim_ tables keep their columns and the F1 rows are unchanged around a mark', async () => {
    const maria = await bookMaria(ctx);
    const COLUMNS: Record<string, string> = {
      sim_customers: 'id,tenant_id,name,date_of_birth,monthly_income,employment_years',
      sim_delinquent_loans: 'id,tenant_id,account_number,borrower_name,days_past_due,overdue_amount,outstanding_balance,source,created_at',
      sim_disbursements: 'id,tenant_id,idempotency_key,application_id,account_number,amount,status,created_at',
      sim_loan_accounts: 'id,tenant_id,idempotency_key,application_id,account_number,principal,tenor_months,annual_rate,total_interest,total_paid,created_at',
      sim_schedule_rows: 'account_id,number,instalment,interest,principal,balance',
    };
    const cols = async (t: string) => (await ctx.ds.query(`SELECT column_name FROM information_schema.columns WHERE table_name = $1 ORDER BY ordinal_position`, [t])).map((r: { column_name: string }) => r.column_name).join(',');
    const before = await snapshot();
    expect((await mark(ctx, maria.accountNumber, { installment: 1, daysPastDue: 5 }, ctx.tokens.demo)).status).toBe(201);
    await loadFeed(ctx);
    expect(await snapshot()).toEqual(before);
    for (const [t, c] of Object.entries(COLUMNS)) expect([t, await cols(t)]).toEqual([t, c]);
  });
});
