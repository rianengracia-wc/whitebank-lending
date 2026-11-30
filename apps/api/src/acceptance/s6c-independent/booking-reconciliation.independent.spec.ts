/**
 * S6C independent acceptance tests for GET /queues/booking-reconciliation (AC-S6C-01 to 15), written from
 * docs/acceptance/s6c-booking-reconciliation.md, the spec delta and the frozen DTO only.
 *
 * Booked cases come from the F1/F2 flows through the API where the criterion says so. Every disagreement is built by SQL on
 * the simulator tables and booking_requests (not append-only); a decision record problem is built by choosing the starting
 * fixture (decision_records and case_history are append-only, so they are only inserted, never changed).
 */
import { randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import { SEED_IDS, TENANT_ID, createDataSource, testing } from '@whitebank/base';
import { RECONCILIATION_BASIS, RECONCILIATION_CHECKS } from '@whitebank/core';
import type { BookingReconciliationDto, ReconciliationCaseDto, ReconciliationCheck } from '@whitebank/core';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { createTestApp, resetSwitches, setSwitch, signIn } from '../../test-utils';
import { OK, PROBLEM, acceptedFixture, acceptedMaria, book, cents, newApplicant, statusOf, Ctx } from '../support';
import { approveCase, joelReferred, recBody, recommend } from '../f2/f2-support';

type User = 'paolo' | 'rina' | 'carlos' | 'marco' | 'ella' | 'diane' | 'demo' | 'celia' | 'leo' | 'jun';
const URL_ = process.env.DATABASE_URL;
const itDb = testing.itWithDb;
const PATH = '/queues/booking-reconciliation';
const MONEY2 = /^\d+\.\d{2}$/;

describe('S6C independent: booking reconciliation report', () => {
  let app: INestApplication;
  let ds: DataSource;
  let ctx: Ctx;
  const tokens = {} as Record<User, string>;

  /** token is null for "no token" (never a default parameter, so undefined cannot send a real token). */
  const call = (method: 'get' | 'post' | 'put' | 'patch' | 'delete', path: string, token: string | null, headers: Record<string, string> | null = null) => {
    let r = request(app.getHttpServer())[method](path);
    if (token !== null) r = r.set('Authorization', `Bearer ${token}`);
    for (const [k, v] of Object.entries(headers ?? {})) r = r.set(k, v);
    return r;
  };
  const report = async (user: User = 'marco'): Promise<BookingReconciliationDto> => {
    const res = await call('get', PATH, tokens[user]);
    if (res.status !== 200) throw new Error(`report answered ${res.status}: ${JSON.stringify(res.body)}`);
    return res.body as BookingReconciliationDto;
  };
  const mismatchOf = (r: BookingReconciliationDto, id: string): ReconciliationCaseDto | undefined => r.mismatches.find((m) => m.applicationId === id);
  const codesOf = (r: BookingReconciliationDto, id: string): string[] => (mismatchOf(r, id)?.findings ?? []).map((f) => f.code).sort();
  const findingOf = (r: BookingReconciliationDto, id: string, code: ReconciliationCheck) => mismatchOf(r, id)?.findings.find((f) => f.code === code);
  const hasCode = async (id: string, code: ReconciliationCheck): Promise<boolean> => codesOf(await report(), id).includes(code);

  const fmt = (c: bigint) => `${c / 100n}.${(c % 100n).toString().padStart(2, '0')}`;
  let seq = 0;

  /** Gives an application the core records of a correct booking (booking request, account, schedule, disbursement) and sets it Booked. */
  async function attach(id: string): Promise<{ accountId: string; accountNumber: string; principal: string; tenor: number }> {
    seq += 1;
    const [a] = await ds.query(
      `SELECT coalesce(offered_amount, amount)::text AS amt, coalesce(offered_tenor_months, tenor_months) AS ten FROM applications WHERE id = $1`,
      [id],
    );
    const principal = a.amt as string;
    const tenor = a.ten as number;
    const accountNumber = `ACC-S6C-${seq}-${randomUUID().slice(0, 8)}`;
    await ds.query(`UPDATE applications SET status = 'Booked', offered_amount = $2, offered_tenor_months = $3 WHERE id = $1`, [id, principal, tenor]);
    const key = `k-s6c-${randomUUID()}`;
    await ds.query(
      `INSERT INTO booking_requests (tenant_id, application_id, status, prepared_by, approved_by, approved_at, idempotency_key, loan_account_number, attempts)
       SELECT $1, $2, 'approved', (SELECT id FROM users WHERE username = 'marco'), (SELECT id FROM users WHERE username = 'ella'), now(), $3, $4, 1`,
      [TENANT_ID, id, key, accountNumber],
    );
    const p = cents(principal);
    const n = BigInt(tenor);
    const interest = 1000n;
    const totalPaid = p + n * interest;
    const [acc] = await ds.query(
      `INSERT INTO sim_loan_accounts (tenant_id, idempotency_key, application_id, account_number, principal, tenor_months, annual_rate, total_interest, total_paid)
       VALUES ($1,$2,$3,$4,$5,$6,12,$7,$8) RETURNING id`,
      [TENANT_ID, `a-${key}`, id, accountNumber, principal, tenor, fmt(n * interest), fmt(totalPaid)],
    );
    const base = p / n;
    let balance = p;
    for (let i = 1n; i <= n; i++) {
      const pr = i === n ? balance : base;
      balance -= pr;
      await ds.query(
        `INSERT INTO sim_schedule_rows (account_id, number, instalment, interest, principal, balance) VALUES ($1,$2,$3,$4,$5,$6)`,
        [acc.id, Number(i), fmt(pr + interest), fmt(interest), fmt(pr), fmt(balance)],
      );
    }
    await ds.query(
      `INSERT INTO sim_disbursements (tenant_id, idempotency_key, application_id, account_number, amount, status) VALUES ($1,$2,$3,$4,$5,'released')`,
      [TENANT_ID, `d-${key}`, id, accountNumber, principal],
    );
    return { accountId: acc.id as string, accountNumber, principal, tenor };
  }
  /** A Booked case built by SQL whose records all agree. */
  async function mkBooked(amount = '150000.00', tenor = 24) {
    const id = await testing.createApplicationInStatus(ds, { status: 'Offer accepted', amount, tenorMonths: tenor, applicantId: await newApplicant(ctx) });
    return { id, ...(await attach(id)) };
  }

  const snapshot = async (): Promise<Record<string, string>> => {
    const tables: { table_name: string }[] = await ds.query(`SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' AND table_type = 'BASE TABLE' ORDER BY 1`);
    const out: Record<string, string> = {};
    for (const { table_name: t } of tables) {
      const [r] = await ds.query(`SELECT count(*)::int AS n, md5(coalesce(string_agg(x::text, '|' ORDER BY x::text), '')) AS h FROM "${t}" x`);
      out[t] = `${r.n}:${r.h}`;
    }
    return out;
  };
  const strip = (r: BookingReconciliationDto) => ({ ...r, generatedAt: null });

  const retry = (id: string, user: User = 'marco') => call('post', `/applications/${id}/booking/retry`, tokens[user]);
  /** A Pending booking approval fixture approved with the core switched to `mode`; returns the Booking failed application id. */
  const failedBy = async (mode: string): Promise<string> => {
    const id = await testing.createApplicationInStatus(ds, { status: 'Pending booking approval', applicantId: await newApplicant(ctx) });
    await setSwitch(app, 'core', mode);
    const res = await call('post', `/applications/${id}/booking/approve`, tokens.ella, { 'Idempotency-Key': `k-${randomUUID()}` });
    expect(res.status).toBe(503);
    await setSwitch(app, 'core', 'off');
    return id;
  };

  beforeAll(async () => {
    if (!URL_) return;
    ds = createDataSource(URL_);
    await ds.initialize();
    await testing.resetAndSeed(ds);
    app = await createTestApp(URL_);
    for (const u of ['paolo', 'rina', 'carlos', 'marco', 'ella', 'diane', 'demo', 'celia', 'leo', 'jun'] as const) tokens[u] = await signIn(app, u);
    ctx = { app, ds, tokens: { paolo: tokens.paolo, rina: tokens.rina, marco: tokens.marco, ella: tokens.ella } };
  });
  beforeEach(async () => {
    if (app) await resetSwitches(app);
  });
  afterAll(async () => {
    await app?.close();
    await ds?.destroy();
  });

  // The first two tests rely on the freshly seeded database: no booking case yet.
  itDb('AC-S6C-11 with no booking case the report answers 200 with zero counts and empty lists', async () => {
    for (const u of ['marco', 'ella'] as const) {
      const res = await call('get', PATH, tokens[u]);
      expect(res.status).toBe(200);
      const body = res.body as BookingReconciliationDto;
      expect(body).toMatchObject({ simulated: true, checked: 0, consistent: 0, mismatches: [], failed: { total: 0, stillFailed: 0, bookedAfterRetry: 0, rows: [] } });
      expect(new Date(body.generatedAt).toString()).not.toBe('Invalid Date');
    }
  });

  itDb('AC-S6C-01 and AC-S6C-11 Maria booked through the API is checked and consistent; with only consistent cases mismatches is empty', async () => {
    const id = await acceptedMaria(ctx);
    expect(OK).toContain((await book(ctx, id)).status);
    expect(await statusOf(ctx, id)).toBe('Booked');
    const r = await report();
    expect(r.checked).toBe(1);
    expect(r.consistent).toBe(1);
    expect(r.mismatches).toEqual([]);
    expect(r.failed).toMatchObject({ total: 0, rows: [] });
  });

  itDb('AC-S6C-01 Joel counter-offer booking (120000.00 over 36, request 200000.00) is consistent and compared with the approved terms', async () => {
    const before = await report();
    const joel = await joelReferred(ctx);
    expect(OK).toContain((await recommend(ctx, joel.id, recBody())).status);
    expect(OK).toContain((await approveCase(ctx, joel.id)).status);
    expect(OK).toContain((await call('post', `/applications/${joel.id}/accept-offer`, tokens.paolo)).status);
    expect(OK).toContain((await book(ctx, joel.id)).status);
    const after = await report();
    expect(after.checked).toBe(before.checked + 1);
    expect(after.consistent).toBe(before.consistent + 1);
    expect(mismatchOf(after, joel.id)).toBeUndefined();
    // Same case built by SQL: a loan on the request (200000.00) instead of the approved terms is a TERMS_MISMATCH with both values.
    const id = await testing.createApplicationInStatus(ds, { status: 'Approved', amount: '200000.00', tenorMonths: 36, ruleSetId: SEED_IDS.ruleSetV2, applicantId: await newApplicant(ctx) });
    const acc = await attach(id);
    expect(acc.principal).toBe('120000.00');
    expect(await hasCode(id, 'TERMS_MISMATCH')).toBe(false);
    await ds.query(`UPDATE sim_loan_accounts SET principal = '200000.00' WHERE id = $1`, [acc.accountId]);
    const f = findingOf(await report(), id, 'TERMS_MISMATCH');
    expect(f).toMatchObject({ expected: '120000.00', found: '200000.00' });
  });

  itDb('AC-S6C-02 a Booked case with no loan account is BOOKED_NO_ACCOUNT', async () => {
    const id = await testing.createApplicationInStatus(ds, { status: 'Offer accepted', applicantId: await newApplicant(ctx) });
    await ds.query(`UPDATE applications SET status = 'Booked' WHERE id = $1`, [id]);
    expect(codesOf(await report(), id)).toContain('BOOKED_NO_ACCOUNT');
  });

  itDb('AC-S6C-02 a booking request loan account number that differs from the loan account is BOOKING_REQUEST_MISMATCH showing both numbers', async () => {
    const ok = await mkBooked();
    const bad = await mkBooked();
    await ds.query(`UPDATE booking_requests SET loan_account_number = 'ACC-OTHER-9999' WHERE application_id = $1`, [bad.id]);
    const r = await report();
    expect(mismatchOf(r, ok.id)).toBeUndefined();
    const f = findingOf(r, bad.id, 'BOOKING_REQUEST_MISMATCH');
    expect(f).toBeDefined();
    expect(`${f?.expected} ${f?.found}`).toContain(bad.accountNumber);
    expect(`${f?.expected} ${f?.found}`).toContain('ACC-OTHER-9999');
  });

  itDb('AC-S6C-03 a failure after commit reports ACCOUNT_BEFORE_BOOKED, and the retry clears it', async () => {
    const id = await failedBy('failure_after_commit');
    expect(await statusOf(ctx, id)).toBe('Booking failed');
    expect((await ds.query(`SELECT count(*)::int AS n FROM sim_loan_accounts WHERE application_id = $1`, [id]))[0].n).toBe(1);
    const mid = await report();
    expect(codesOf(mid, id)).toContain('ACCOUNT_BEFORE_BOOKED');
    expect(mismatchOf(mid, id)?.status).toBe('Booking failed');
    await setSwitch(app, 'core', 'off');
    expect((await retry(id)).status).toBe(200);
    expect(await statusOf(ctx, id)).toBe('Booked');
    const after = await report();
    expect(mismatchOf(after, id)).toBeUndefined();
  });

  itDb('AC-S6C-03 a disbursement without an account while the status is not Booked is ACCOUNT_BEFORE_BOOKED; a schedule row alone too', async () => {
    const d = await testing.createApplicationInStatus(ds, { status: 'Offer accepted', applicantId: await newApplicant(ctx) });
    await ds.query(
      `INSERT INTO sim_disbursements (tenant_id, idempotency_key, application_id, account_number, amount, status) VALUES ($1,$2,$3,'ACC-LONELY-1','150000.00','released')`,
      [TENANT_ID, `d-${randomUUID()}`, d],
    );
    const s = await testing.createApplicationInStatus(ds, { status: 'Offer accepted', applicantId: await newApplicant(ctx) });
    const acc = await attach(s);
    await ds.query(`UPDATE applications SET status = 'Offer accepted' WHERE id = $1`, [s]);
    expect(acc.accountId).toBeDefined();
    const r = await report();
    expect(codesOf(r, d)).toContain('ACCOUNT_BEFORE_BOOKED');
    expect(codesOf(r, s)).toContain('ACCOUNT_BEFORE_BOOKED');
  });

  itDb('AC-S6C-04 a principal that differs is TERMS_MISMATCH with expected 150000.00 and found 149999.99; a tenor that differs too; correct terms are not flagged', async () => {
    const ok = await mkBooked();
    const money = await mkBooked();
    const tenor = await mkBooked();
    await ds.query(`UPDATE sim_loan_accounts SET principal = '149999.99' WHERE id = $1`, [money.accountId]);
    await ds.query(`UPDATE sim_loan_accounts SET tenor_months = 23 WHERE id = $1`, [tenor.accountId]);
    const r = await report();
    expect(await codesOf(r, ok.id)).not.toContain('TERMS_MISMATCH');
    expect(findingOf(r, money.id, 'TERMS_MISMATCH')).toMatchObject({ expected: '150000.00', found: '149999.99' });
    const t = findingOf(r, tenor.id, 'TERMS_MISMATCH');
    expect(t?.expected).toMatch(/\b24\b/);
    expect(t?.found).toMatch(/\b23\b/);
  });

  itDb('AC-S6C-05 a schedule off by one centavo, a missing schedule, a wrong row count, a non-zero last balance and principal rows that do not total are SCHEDULE_MISMATCH', async () => {
    const ok = await mkBooked();
    const centavo = await mkBooked();
    const missing = await mkBooked();
    const fewer = await mkBooked();
    const lastBalance = await mkBooked();
    const principalRows = await mkBooked();
    await ds.query(`UPDATE sim_schedule_rows SET instalment = instalment - 0.01 WHERE account_id = $1 AND number = 1`, [centavo.accountId]);
    await ds.query(`DELETE FROM sim_schedule_rows WHERE account_id = $1`, [missing.accountId]);
    await ds.query(`DELETE FROM sim_schedule_rows WHERE account_id = $1 AND number = 3`, [fewer.accountId]);
    await ds.query(`UPDATE sim_schedule_rows SET balance = 0.01 WHERE account_id = $1 AND number = 24`, [lastBalance.accountId]);
    await ds.query(`UPDATE sim_schedule_rows SET principal = principal + 0.01 WHERE account_id = $1 AND number = 2`, [principalRows.accountId]);
    const r = await report();
    expect(mismatchOf(r, ok.id)).toBeUndefined();
    for (const c of [centavo, missing, fewer, lastBalance, principalRows]) expect(codesOf(r, c.id)).toContain('SCHEDULE_MISMATCH');
  });

  itDb('AC-S6C-05 loans of 20000.10 over 7 and 99999.99 over 37 booked through the API are not flagged', async () => {
    const before = await report();
    const ids: string[] = [];
    for (const [amount, tenor] of [['20000.10', 7], ['99999.99', 37]] as const) {
      const id = await acceptedFixture(ctx, amount, tenor);
      expect(OK).toContain((await book(ctx, id)).status);
      ids.push(id);
    }
    const after = await report();
    for (const id of ids) {
      expect(mismatchOf(after, id)).toBeUndefined();
      expect(codesOf(after, id)).not.toContain('SCHEDULE_MISMATCH');
    }
    expect(after.checked).toBe(before.checked + 2);
    expect(after.consistent).toBe(before.consistent + 2);
  });

  itDb('AC-S6C-06 no disbursement, a different disbursement amount and a different disbursement account number are DISBURSEMENT_MISMATCH', async () => {
    const ok = await mkBooked();
    const none = await mkBooked();
    const amount = await mkBooked();
    const number = await mkBooked();
    await ds.query(`DELETE FROM sim_disbursements WHERE application_id = $1`, [none.id]);
    await ds.query(`UPDATE sim_disbursements SET amount = amount - 0.01 WHERE application_id = $1`, [amount.id]);
    await ds.query(`UPDATE sim_disbursements SET account_number = 'ACC-ELSEWHERE-1' WHERE application_id = $1`, [number.id]);
    const r = await report();
    expect(mismatchOf(r, ok.id)).toBeUndefined();
    for (const c of [none, amount, number]) expect(codesOf(r, c.id)).toContain('DISBURSEMENT_MISMATCH');
  });

  itDb('AC-S6C-07 a booking request that does not fit the status is BOOKING_REQUEST_MISMATCH (Booked, Booking failed, Pending booking approval)', async () => {
    const booked = await mkBooked();
    await ds.query(`UPDATE booking_requests SET status = 'pending' WHERE application_id = $1`, [booked.id]);
    const failedCase = await testing.createApplicationInStatus(ds, { status: 'Booking failed', applicantId: await newApplicant(ctx), failedBooking: { key: 'k-s6c-07-a' } });
    const pendingCase = await testing.createApplicationInStatus(ds, { status: 'Pending booking approval', applicantId: await newApplicant(ctx) });
    const failedOk = await testing.createApplicationInStatus(ds, { status: 'Booking failed', applicantId: await newApplicant(ctx), failedBooking: { key: 'k-s6c-07-b' } });
    const pendingOk = await testing.createApplicationInStatus(ds, { status: 'Pending booking approval', applicantId: await newApplicant(ctx) });
    await ds.query(`UPDATE booking_requests SET status = 'approved' WHERE application_id = $1`, [failedCase]);
    await ds.query(`UPDATE booking_requests SET status = 'failed' WHERE application_id = $1`, [pendingCase]);
    const r = await report();
    for (const id of [booked.id, failedCase, pendingCase]) expect(codesOf(r, id)).toContain('BOOKING_REQUEST_MISMATCH');
    // Controls: the same statuses with a fitting request are not flagged for this code.
    for (const id of [failedOk, pendingOk]) expect(codesOf(r, id)).not.toContain('BOOKING_REQUEST_MISMATCH');
  });

  itDb('AC-S6C-08 no decision record, a decline outcome, a different requested amount or tenor, and a refer outcome without an approved approval are DECISION_MISMATCH', async () => {
    const ok = await mkBooked();
    // No decision record: a Submitted fixture has none.
    const none = await testing.createApplicationInStatus(ds, { status: 'Submitted', applicantId: await newApplicant(ctx) });
    await attach(none);
    // Decline outcome on a Booked case.
    const decline = await testing.createApplicationInStatus(ds, { status: 'Declined', applicantId: await newApplicant(ctx) });
    await attach(decline);
    // Requested amount and tenor of the application changed after the decision.
    const amount = await mkBooked();
    await ds.query(`UPDATE applications SET amount = '150000.01' WHERE id = $1`, [amount.id]);
    const tenor = await mkBooked();
    await ds.query(`UPDATE applications SET tenor_months = 25 WHERE id = $1`, [tenor.id]);
    // Refer outcome and no approval at all.
    const refer = await testing.createApplicationInStatus(ds, { status: 'Referred', applicantId: await newApplicant(ctx) });
    await attach(refer);
    // Control: a refer outcome with an approved approval (Rina) is not a DECISION_MISMATCH.
    const referOk = await testing.createApplicationInStatus(ds, { status: 'Approved', amount: '150000.00', tenorMonths: 24, recommendation: { decision: 'approve' }, applicantId: await newApplicant(ctx) });
    await attach(referOk);
    const r = await report();
    expect(mismatchOf(r, ok.id)).toBeUndefined();
    for (const id of [none, decline, amount.id, tenor.id, refer]) expect(codesOf(r, id)).toContain('DECISION_MISMATCH');
    expect(codesOf(r, referOk)).not.toContain('DECISION_MISMATCH');
  });

  itDb('AC-S6C-09 a case with several problems is listed once with every finding, with code, message, expected and found; two reads give the same body', async () => {
    const c = await mkBooked();
    await ds.query(`DELETE FROM sim_disbursements WHERE application_id = $1`, [c.id]);
    await ds.query(`UPDATE sim_schedule_rows SET instalment = instalment + 0.01 WHERE account_id = $1 AND number = 1`, [c.accountId]);
    const first = await report();
    const second = await report();
    expect(first.mismatches.filter((m) => m.applicationId === c.id)).toHaveLength(1);
    const m = mismatchOf(first, c.id);
    expect(m?.status).toBe('Booked');
    expect(m?.findings.map((f) => f.code).sort()).toEqual(['DISBURSEMENT_MISMATCH', 'SCHEDULE_MISMATCH']);
    for (const f of m?.findings ?? []) {
      expect(RECONCILIATION_CHECKS).toContain(f.code);
      for (const v of [f.message, f.expected, f.found]) {
        expect(typeof v).toBe('string');
        expect(v.length).toBeGreaterThan(0);
      }
    }
    expect(strip(second)).toEqual(strip(first));
  });

  itDb('AC-S6C-09 the list is oldest case first, then id', async () => {
    const mk = async (at: string) => {
      const c = await mkBooked();
      await ds.query(`UPDATE applications SET created_at = $2, updated_at = $2 WHERE id = $1`, [c.id, at]);
      await ds.query(`UPDATE booking_requests SET prepared_at = $2 WHERE application_id = $1`, [c.id, at]);
      await ds.query(`UPDATE sim_loan_accounts SET created_at = $2 WHERE id = $1`, [c.accountId, at]);
      await ds.query(`DELETE FROM sim_disbursements WHERE application_id = $1`, [c.id]);
      return c.id;
    };
    const newest = await mk('2030-03-01T00:00:00Z');
    const tieA = await mk('2030-02-01T00:00:00Z');
    const tieB = await mk('2030-02-01T00:00:00Z');
    const oldest = await mk('2030-01-01T00:00:00Z');
    const [lo, hi] = [tieA, tieB].sort();
    const mine = new Set([newest, tieA, tieB, oldest]);
    const order = (await report()).mismatches.map((m) => m.applicationId).filter((id) => mine.has(id));
    expect(order).toEqual([oldest, lo, hi, newest]);
  });

  itDb('AC-S6C-10 a failed booking that a retry booked counts as booked_after_retry with its attempts and last failure reason', async () => {
    const before = await report();
    const id = await failedBy('timeout');
    const mid = await report();
    expect(mid.failed.total).toBe(before.failed.total + 1);
    expect(mid.failed.stillFailed).toBe(before.failed.stillFailed + 1);
    expect(mid.failed.rows.find((r) => r.applicationId === id)).toMatchObject({ status: 'Booking failed', outcome: 'still_failed', attempts: 3 });
    expect((await retry(id)).status).toBe(200);
    const after = await report();
    expect(after.failed.total).toBe(before.failed.total + 1);
    expect(after.failed.stillFailed).toBe(before.failed.stillFailed);
    expect(after.failed.bookedAfterRetry).toBe(before.failed.bookedAfterRetry + 1);
    const row = after.failed.rows.find((r) => r.applicationId === id);
    const [req] = await ds.query(`SELECT attempts, last_failure_reason FROM booking_requests WHERE application_id = $1`, [id]);
    expect(row).toMatchObject({ status: 'Booked', outcome: 'booked_after_retry', attempts: req.attempts });
    expect(row?.attempts).toBe(4);
    expect(row?.lastFailureReason).toBe(req.last_failure_reason ?? '');
  });

  itDb('AC-S6C-10 a retry that fails again stays still_failed with its attempts raised and is also in the Booking failed queue', async () => {
    const before = await report();
    const id = await failedBy('timeout');
    await setSwitch(app, 'core', 'malformed');
    expect((await retry(id)).status).toBe(503);
    await setSwitch(app, 'core', 'off');
    const [req] = await ds.query(`SELECT attempts, last_failure_reason FROM booking_requests WHERE application_id = $1`, [id]);
    expect(req.attempts).toBeGreaterThan(3);
    const after = await report();
    const row = after.failed.rows.find((r) => r.applicationId === id);
    expect(row).toMatchObject({ outcome: 'still_failed', status: 'Booking failed', attempts: req.attempts, lastFailureReason: req.last_failure_reason });
    expect(after.failed.stillFailed).toBe(before.failed.stillFailed + 1);
    expect(after.failed.total).toBe(before.failed.total + 1);
    const queue = await call('get', '/queues/booking-failed', tokens.marco);
    expect(queue.body.some((q: { applicationId: string }) => q.applicationId === id)).toBe(true);
  });

  itDb('AC-S6C-10 a case that ever failed and is now in another status is outcome other with the status named', async () => {
    const id = await failedBy('timeout');
    await ds.query(`UPDATE applications SET status = 'Referred' WHERE id = $1`, [id]);
    const r = await report();
    const row = r.failed.rows.find((x) => x.applicationId === id);
    expect(row).toMatchObject({ outcome: 'other', status: 'Referred' });
  });

  itDb('AC-S6C-12 reading the report writes nothing: no row, no updated_at, no history, and the lapsed offer is not expired', async () => {
    await failedBy('timeout');
    await mkBooked();
    const lapsed = await testing.createApplicationInStatus(ds, { status: 'Auto-approved', applicantId: await newApplicant(ctx) });
    await ds.query(`UPDATE applications SET created_at = '2020-01-01T00:00:00Z', updated_at = '2020-01-01T00:00:00Z' WHERE id = $1`, [lapsed]);
    const before = await snapshot();
    const a = await report('marco');
    const b = await report('ella');
    const c = await report('marco');
    expect(await snapshot()).toEqual(before);
    expect(strip(b)).toEqual(strip(a));
    expect(strip(c)).toEqual(strip(a));
    expect(await statusOf(ctx, lapsed)).toBe('Auto-approved');
  });

  itDb('AC-S6C-13 the body is labelled simulated, states it checks our own records, and carries ids, statuses, the applicant name the queue also shows, and findings', async () => {
    const NAME = 'Quentin Zephyrine Privacy';
    const KEY = 'k-secret-s6c13-key';
    const NOTE = 'zzprivate-note-s6c13';
    const applicantId = await newApplicant(ctx, undefined, NAME);
    const id = await testing.createApplicationInStatus(ds, { status: 'Offer accepted', applicantId });
    const acc = await attach(id);
    await ds.query(`UPDATE booking_requests SET idempotency_key = $2 WHERE application_id = $1`, [id, KEY]);
    await ds.query(`DELETE FROM sim_disbursements WHERE application_id = $1`, [id]);
    await ds.query(`INSERT INTO case_history (tenant_id, application_id, actor_type, actor_name, action, note) VALUES ($1,$2,'user','Marco Bautista','Booking failed',$3)`, [TENANT_ID, id, JSON.stringify({ note: NOTE })]);
    const failedId = await testing.createApplicationInStatus(ds, { status: 'Booking failed', applicantId: await newApplicant(ctx, undefined, `${NAME} Two`), failedBooking: { key: KEY + '-2' } });
    await ds.query(`INSERT INTO case_history (tenant_id, application_id, actor_type, actor_name, action, note) VALUES ($1,$2,'user','Ella Reyes','Booking failed',$3)`, [TENANT_ID, failedId, JSON.stringify({ note: NOTE })]);
    expect(acc.accountNumber).toBeTruthy();
    const res = await call('get', PATH, tokens.ella);
    expect(res.status).toBe(200);
    const body = res.body as BookingReconciliationDto;
    expect(body.simulated).toBe(true);
    expect(body.basis).toBe(RECONCILIATION_BASIS);
    expect(Object.keys(body).sort()).toEqual(['basis', 'checked', 'consistent', 'failed', 'generatedAt', 'mismatches', 'simulated']);
    expect(Object.keys(body.failed).sort()).toEqual(['bookedAfterRetry', 'rows', 'stillFailed', 'total']);
    expect(mismatchOf(body, id)).toBeDefined();
    for (const m of body.mismatches) expect(Object.keys(m).sort()).toEqual(['applicantName', 'applicationId', 'findings', 'status']);
    for (const f of body.failed.rows) expect(Object.keys(f).sort()).toEqual(['applicantName', 'applicationId', 'attempts', 'lastFailureReason', 'outcome', 'status']);
    expect(mismatchOf(body, id)?.applicantName).toBe(NAME);
    expect(body.failed.rows.find((x) => x.applicationId === failedId)?.applicantName).toBe(`${NAME} Two`);
    const json = JSON.stringify(body);
    for (const secret of [KEY, NOTE, 'Marco Bautista', 'Ella Reyes', 'Paolo Tan', 'Rina Aquino', 'marco', 'ella', 'paolo']) expect(json).not.toContain(secret);
  });

  itDb('AC-S6C-14 loan ops and the supervisor read the report (200 with the report shape)', async () => {
    for (const u of ['marco', 'ella'] as const) {
      const res = await call('get', PATH, tokens[u]);
      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({ simulated: true, mismatches: expect.any(Array), failed: { rows: expect.any(Array) } });
      expect(typeof res.body.checked).toBe('number');
      expect(typeof res.body.consistent).toBe('number');
    }
  });

  itDb('AC-S6C-14 every other role gets 403 and no token gets 401, with no report in the body', async () => {
    for (const u of ['paolo', 'rina', 'carlos', 'diane', 'jun', 'demo', 'celia', 'leo'] as const) {
      const res = await call('get', PATH, tokens[u]);
      expect(res.status).toBe(403);
      expect(res.headers['content-type']).toMatch(PROBLEM);
      expect(res.body.mismatches).toBeUndefined();
    }
    const none = await call('get', PATH, null);
    expect(none.status).toBe(401);
    expect(none.body.mismatches).toBeUndefined();
    const garbage = await call('get', PATH, 'not-a-token');
    expect(garbage.status).toBe(401);
  });

  itDb('AC-S6C-15 POST, PUT, PATCH and DELETE are rejected and nothing changes', async () => {
    await mkBooked();
    const before = await snapshot();
    for (const u of ['marco', 'ella'] as const) {
      for (const method of ['post', 'put', 'patch', 'delete'] as const) {
        const res = await call(method, PATH, tokens[u]);
        expect(res.status).toBeGreaterThanOrEqual(400);
        expect(res.status).toBeLessThan(500);
      }
    }
    for (const method of ['post', 'put', 'patch', 'delete'] as const) expect((await call(method, PATH, null)).status).toBeGreaterThanOrEqual(400);
    expect(await snapshot()).toEqual(before);
  });

  itDb('AC-S6C-13 every finding code carries money as decimal strings where the value is money', async () => {
    const c = await mkBooked();
    await ds.query(`UPDATE sim_loan_accounts SET principal = '149999.99' WHERE id = $1`, [c.accountId]);
    const f = findingOf(await report(), c.id, 'TERMS_MISMATCH');
    expect(f?.expected).toMatch(MONEY2);
    expect(f?.found).toMatch(MONEY2);
  });
});
