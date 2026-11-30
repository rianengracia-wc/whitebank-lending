/**
 * S6c acceptance: the booking reconciliation report (LND-BKG-005). Covers AC-S6C-01 to 15.
 * Booked cases come from the F1/F2 flows through the API; each disagreement is built with SQL on the simulator tables and
 * the booking request (not append-only). Decision records are append-only, so a case with no or a declined record is inserted directly.
 * The report covers every booking case in the database, so a test looks up its own case by id; the first two tests run on the fresh seed.
 */
import { randomUUID } from 'node:crypto';
import { SEED_IDS, TENANT_ID, testing } from '@whitebank/base';
import type { BookingReconciliationDto, ReconciliationCaseDto } from '@whitebank/core';
import { resetSwitches, setSwitch, signIn } from '../../test-utils';
import { Ctx, OK, boot, book, call, itDb, newApplicant, shutdown, statusOf, acceptedFixture, acceptedMaria, personaApplicant, created } from '../support';
import { approveCase, recBody, recommend } from '../f2/f2-support';

const ROUTE = '/queues/booking-reconciliation';
type Role = 'paolo' | 'rina' | 'marco' | 'ella';

describe('S6c acceptance: booking reconciliation report', () => {
  let ctx: Ctx;
  beforeAll(async () => {
    if (process.env.DATABASE_URL) ctx = await boot();
  });
  beforeEach(async () => {
    if (ctx) await resetSwitches(ctx.app);
  });
  afterAll(() => shutdown(ctx));

  const q = (sql: string, p: unknown[] = []) => ctx.ds.query(sql, p);
  const read = async (user: Role = 'marco'): Promise<BookingReconciliationDto> => {
    const res = await call(ctx, 'get', ROUTE, ctx.tokens[user]);
    expect(res.status).toBe(200);
    return res.body as BookingReconciliationDto;
  };
  const entry = (r: BookingReconciliationDto, id: string): ReconciliationCaseDto | undefined => r.mismatches.find((m) => m.applicationId === id);
  const codesOf = (r: BookingReconciliationDto, id: string): string[] => entry(r, id)?.findings.map((f) => f.code) ?? [];
  const accountOf = async (id: string) => (await q(`SELECT id, account_number FROM sim_loan_accounts WHERE application_id = $1`, [id]))[0] as { id: string; account_number: string };

  /** A loan booked through the API (fixture Offer accepted, prepared by Marco, approved by Ella). */
  async function booked(amount = '150000.00', tenor = 24): Promise<string> {
    const id = await acceptedFixture(ctx, amount, tenor);
    expect(OK).toContain((await book(ctx, id)).status);
    expect(await statusOf(ctx, id)).toBe('Booked');
    return id;
  }
  const pending = async () => testing.createApplicationInStatus(ctx.ds, { status: 'Pending booking approval', applicantId: await newApplicant(ctx) });
  const approveBooking = (id: string, key = `k-${randomUUID()}`) =>
    call(ctx, 'post', `/applications/${id}/booking/approve`, ctx.tokens.ella, undefined, { 'Idempotency-Key': key });
  const retry = (id: string) => call(ctx, 'post', `/applications/${id}/booking/retry`, ctx.tokens.marco);
  const bookingRow = async (id: string) => (await q(`SELECT * FROM booking_requests WHERE application_id = $1`, [id]))[0];

  /** Joel's counter-offer of 120000.00 over 36 months, booked through the API. */
  async function joelBooked(): Promise<string> {
    const app = await created(ctx, await personaApplicant(ctx, 'joel'), { amount: '200000.00', tenorMonths: 36 });
    expect(OK).toContain((await recommend(ctx, app.id, recBody())).status);
    expect(OK).toContain((await approveCase(ctx, app.id)).status);
    expect(OK).toContain((await call(ctx, 'post', `/applications/${app.id}/accept-offer`, ctx.tokens.paolo)).status);
    expect(OK).toContain((await book(ctx, app.id)).status);
    return app.id;
  }

  /** A Booked application inserted directly with every record consistent, so a test can leave out or change the decision record. */
  async function direct(decision: { outcome: string; amount?: string; tenor?: number } | null): Promise<string> {
    const id = randomUUID();
    await q(
      `INSERT INTO applications (id, tenant_id, applicant_id, product_id, ruleset_version_id, amount, tenor_months, status, created_by, offered_amount, offered_tenor_months)
       VALUES ($1,$2,$3,$4,$5,'1000.00',1,'Booked',$6,'1000.00',1)`,
      [id, TENANT_ID, await newApplicant(ctx), SEED_IDS.product, SEED_IDS.ruleSetV1, SEED_IDS.paolo],
    );
    if (decision) {
      await q(
        `INSERT INTO decision_records (tenant_id, application_id, ruleset_version, scorecard_version, inputs, rule_results, reason_codes, outcome)
         VALUES ($1,$2,'v1','v1',$3,'[]','[]',$4)`,
        [TENANT_ID, id, JSON.stringify({ application: { amount: decision.amount ?? '1000.00', tenorMonths: decision.tenor ?? 1 } }), decision.outcome],
      );
    }
    const [acc] = await q(
      `INSERT INTO sim_loan_accounts (tenant_id, idempotency_key, application_id, account_number, principal, tenor_months, annual_rate, total_interest, total_paid)
       VALUES ($1,$2,$3,$4,'1000.00',1,'12.0000','10.00','1010.00') RETURNING id`,
      [TENANT_ID, `fx-${id}`, id, `LN-${id.slice(0, 8)}`],
    );
    await q(`INSERT INTO sim_schedule_rows (account_id, number, instalment, interest, principal, balance) VALUES ($1,1,'1010.00','10.00','1000.00','0.00')`, [acc.id]);
    await q(`INSERT INTO sim_disbursements (tenant_id, idempotency_key, application_id, account_number, amount, status) VALUES ($1,$2,$3,$4,'1000.00','disbursed')`, [TENANT_ID, `fx-${id}`, id, `LN-${id.slice(0, 8)}`]);
    await q(
      `INSERT INTO booking_requests (tenant_id, application_id, status, prepared_by, approved_by, approved_at, idempotency_key, loan_account_number, attempts)
       VALUES ($1,$2,'approved',$3,$4,now(),$5,$6,1)`,
      [TENANT_ID, id, SEED_IDS.marco, SEED_IDS.ella, `fx-${id}`, `LN-${id.slice(0, 8)}`],
    );
    return id;
  }

  // The two tests below run first on the freshly seeded database (no booking case yet).
  itDb('AC-S6C-11 no booking case gives an empty report', async () => {
    const r = await read('marco');
    expect(r).toMatchObject({ simulated: true, checked: 0, consistent: 0, mismatches: [], failed: { total: 0, stillFailed: 0, bookedAfterRetry: 0, rows: [] } });
    expect(Number.isNaN(Date.parse(r.generatedAt))).toBe(false);
  });

  itDb("AC-S6C-01 Maria's loan and Joel's counter-offer loan are consistent", async () => {
    const maria = await acceptedMaria(ctx);
    expect(OK).toContain((await book(ctx, maria)).status);
    const joel = await joelBooked();
    expect(await q(`SELECT principal::text AS p, tenor_months FROM sim_loan_accounts WHERE application_id = $1`, [joel])).toEqual([{ p: '120000.00', tenor_months: 36 }]);
    const r = await read('ella');
    expect(r.mismatches).toEqual([]);
    expect(r.checked).toBe(2);
    expect(r.consistent).toBe(2);
    expect(r.failed.total).toBe(0);
  });

  itDb('AC-S6C-02 a Booked case without a loan account is reported', async () => {
    const id = await booked();
    await q(`DELETE FROM sim_schedule_rows WHERE account_id IN (SELECT id FROM sim_loan_accounts WHERE application_id = $1)`, [id]);
    await q(`DELETE FROM sim_disbursements WHERE application_id = $1`, [id]);
    await q(`DELETE FROM sim_loan_accounts WHERE application_id = $1`, [id]);
    expect(codesOf(await read(), id)).toContain('BOOKED_NO_ACCOUNT');
  });

  itDb('AC-S6C-02 a loan account number that differs from the booking request is reported with both numbers', async () => {
    const id = await booked();
    const { account_number: held } = await accountOf(id);
    await q(`UPDATE booking_requests SET loan_account_number = 'LN-OTHER-1' WHERE application_id = $1`, [id]);
    const f = entry(await read(), id)?.findings.find((x) => x.code === 'BOOKING_REQUEST_MISMATCH');
    expect(f).toBeDefined();
    expect(f).toMatchObject({ expected: held, found: 'LN-OTHER-1' });
  });

  itDb('AC-S6C-03 a loan account while the status is not Booked is reported, and the retry clears it', async () => {
    const id = await pending();
    await setSwitch(ctx.app, 'core', 'failure_after_commit');
    expect((await approveBooking(id)).status).toBe(503);
    expect(await statusOf(ctx, id)).toBe('Booking failed');
    await setSwitch(ctx.app, 'core', 'off');
    expect(codesOf(await read(), id)).toContain('ACCOUNT_BEFORE_BOOKED');
    expect(OK).toContain((await retry(id)).status);
    expect(await statusOf(ctx, id)).toBe('Booked');
    const after = await read();
    expect(entry(after, id)).toBeUndefined();
  });

  itDb('AC-S6C-03 a disbursement while the status is not Booked is reported', async () => {
    const id = await booked();
    await q(`UPDATE applications SET status = 'Offer accepted' WHERE id = $1`, [id]);
    expect(codesOf(await read(), id)).toContain('ACCOUNT_BEFORE_BOOKED');
  });

  itDb('AC-S6C-04 terms that differ are reported with the expected and found values', async () => {
    const id = await booked('150000.00', 24);
    await q(`UPDATE sim_loan_accounts SET principal = '149999.99' WHERE application_id = $1`, [id]);
    const f = entry(await read(), id)?.findings.filter((x) => x.code === 'TERMS_MISMATCH');
    expect(f).toEqual([expect.objectContaining({ expected: '150000.00', found: '149999.99' })]);
  });

  itDb('AC-S6C-04 a counter-offer case is compared with the approved terms, not the request', async () => {
    const id = await joelBooked();
    await q(`UPDATE sim_loan_accounts SET principal = '200000.00' WHERE application_id = $1`, [id]);
    const f = entry(await read(), id)?.findings.find((x) => x.code === 'TERMS_MISMATCH');
    expect(f).toMatchObject({ expected: '120000.00', found: '200000.00' });
    await q(`UPDATE sim_loan_accounts SET principal = '120000.00', tenor_months = 24 WHERE application_id = $1`, [id]);
    const t = entry(await read(), id)?.findings.find((x) => x.code === 'TERMS_MISMATCH');
    expect(t).toMatchObject({ expected: '36 months', found: '24 months' });
  });

  itDb('AC-S6C-05 a schedule that is off by one centavo is reported', async () => {
    const id = await booked();
    await q(`UPDATE sim_schedule_rows SET instalment = instalment - 0.01 WHERE number = 1 AND account_id IN (SELECT id FROM sim_loan_accounts WHERE application_id = $1)`, [id]);
    const f = entry(await read(), id)?.findings.filter((x) => x.code === 'SCHEDULE_MISMATCH');
    expect(f).toHaveLength(1);
    expect(f?.[0].expected).toMatch(/^\d+\.\d{2}$/);
    expect(f?.[0].found).toMatch(/^\d+\.\d{2}$/);
  });

  itDb('AC-S6C-05 a correct schedule is not flagged (20000.10 over 7, 99999.99 over 37)', async () => {
    const a = await booked('20000.10', 7);
    const b = await booked('99999.99', 37);
    const r = await read();
    for (const id of [a, b]) {
      expect(entry(r, id)).toBeUndefined();
      expect(codesOf(r, id)).not.toContain('SCHEDULE_MISMATCH');
    }
  });

  itDb('AC-S6C-05 a missing schedule, a wrong row count and a non-zero last balance are reported', async () => {
    const none = await booked();
    const fewer = await booked();
    const balance = await booked();
    const acc = (id: string) => `(SELECT id FROM sim_loan_accounts WHERE application_id = '${id}')`;
    await q(`DELETE FROM sim_schedule_rows WHERE account_id IN ${acc(none)}`);
    await q(`DELETE FROM sim_schedule_rows WHERE number = 24 AND account_id IN ${acc(fewer)}`);
    await q(`UPDATE sim_schedule_rows SET balance = '0.01' WHERE number = 24 AND account_id IN ${acc(balance)}`);
    const r = await read();
    for (const id of [none, fewer, balance]) expect(codesOf(r, id)).toContain('SCHEDULE_MISMATCH');
    expect(entry(r, balance)?.findings.map((f) => f.code)).toEqual(['SCHEDULE_MISMATCH']);
    expect(entry(r, balance)?.findings[0]).toMatchObject({ expected: '0.00', found: '0.01' });
  });

  itDb('AC-S6C-06 a disbursement that does not agree is reported', async () => {
    const none = await booked();
    const amount = await booked();
    const number = await booked();
    await q(`DELETE FROM sim_disbursements WHERE application_id = $1`, [none]);
    await q(`UPDATE sim_disbursements SET amount = '149999.99' WHERE application_id = $1`, [amount]);
    await q(`UPDATE sim_disbursements SET account_number = 'LN-ELSEWHERE' WHERE application_id = $1`, [number]);
    const r = await read();
    for (const id of [none, amount, number]) expect(codesOf(r, id)).toContain('DISBURSEMENT_MISMATCH');
  });

  itDb('AC-S6C-07 a booking request that does not fit the status is reported', async () => {
    const bookedCase = await booked();
    await q(`UPDATE booking_requests SET status = 'pending' WHERE application_id = $1`, [bookedCase]);
    const failedCase = await testing.createApplicationInStatus(ctx.ds, { status: 'Booking failed', applicantId: await newApplicant(ctx), failedBooking: { key: `k-${randomUUID()}` } });
    await q(`UPDATE booking_requests SET status = 'approved' WHERE application_id = $1`, [failedCase]);
    const pendingCase = await pending();
    await q(`UPDATE booking_requests SET status = 'failed' WHERE application_id = $1`, [pendingCase]);
    const r = await read();
    for (const id of [bookedCase, failedCase, pendingCase]) expect(codesOf(r, id)).toContain('BOOKING_REQUEST_MISMATCH');
  });

  itDb('AC-S6C-08 a decision record problem is reported', async () => {
    const none = await direct(null);
    const declined = await direct({ outcome: 'decline' });
    const amount = await direct({ outcome: 'auto_approve', amount: '1000.01' });
    const tenor = await direct({ outcome: 'auto_approve', tenor: 2 });
    const refer = await direct({ outcome: 'refer' });
    const ok = await direct({ outcome: 'auto_approve' });
    const r = await read();
    for (const id of [none, declined, amount, tenor, refer]) expect(codesOf(r, id)).toEqual(['DECISION_MISMATCH']);
    expect(entry(r, ok)).toBeUndefined();
    // a refer case with an approved approval is consistent
    const approved = await direct({ outcome: 'refer' });
    const [rec] = await q(`SELECT id FROM decision_records WHERE application_id = $1`, [approved]);
    await q(
      `INSERT INTO approvals (tenant_id, application_id, decision_record_id, outcome, approver_id, amount, limit_amount) VALUES ($1,$2,$3,'approved',$4,'1000.00','1000000.00')`,
      [TENANT_ID, approved, rec.id, SEED_IDS.rina],
    );
    expect(entry(await read(), approved)).toBeUndefined();
  });

  itDb('AC-S6C-09 a case with several problems is listed once with every finding, in a fixed order', async () => {
    const id = await booked();
    await q(`DELETE FROM sim_disbursements WHERE application_id = $1`, [id]);
    await q(`UPDATE sim_schedule_rows SET instalment = instalment + 5 WHERE number = 1 AND account_id IN (SELECT id FROM sim_loan_accounts WHERE application_id = $1)`, [id]);
    const first = await read();
    const second = await read();
    expect(first.mismatches.filter((m) => m.applicationId === id)).toHaveLength(1);
    const e = entry(first, id);
    expect(e?.findings.map((f) => f.code).sort()).toEqual(['DISBURSEMENT_MISMATCH', 'SCHEDULE_MISMATCH']);
    for (const f of e?.findings ?? []) {
      expect(f.message).toBeTruthy();
      expect(f.expected).toBeTruthy();
      expect(f.found).toBeTruthy();
    }
    const strip = ({ generatedAt, ...rest }: BookingReconciliationDto) => rest; // eslint-disable-line @typescript-eslint/no-unused-vars
    expect(strip(second)).toEqual(strip(first));
    const ids = first.mismatches.map((m) => m.applicationId);
    const sorted = (await q(`SELECT id FROM applications WHERE id = ANY($1::uuid[]) ORDER BY created_at, id`, [ids])).map((x: { id: string }) => x.id);
    expect(ids).toEqual(sorted);
    expect(ids.length).toBeGreaterThan(1);
  });

  itDb('AC-S6C-10 a failed booking that a retry booked is counted as booked after retry', async () => {
    const id = await pending();
    await setSwitch(ctx.app, 'core', 'timeout');
    expect((await approveBooking(id)).status).toBe(503);
    await setSwitch(ctx.app, 'core', 'off');
    let r = await read();
    expect(r.failed.rows.find((x) => x.applicationId === id)).toMatchObject({ outcome: 'still_failed', status: 'Booking failed' });
    expect(OK).toContain((await retry(id)).status);
    r = await read();
    const stored = await bookingRow(id);
    const row = r.failed.rows.find((x) => x.applicationId === id);
    expect(row).toEqual({ applicationId: id, applicantName: 'Test Applicant', status: 'Booked', attempts: stored.attempts, lastFailureReason: stored.last_failure_reason, outcome: 'booked_after_retry' });
    expect(row?.attempts).toBe(4);
    expect(row?.lastFailureReason).toBe('The core did not answer in time');
    expect(r.failed.total).toBe(r.failed.rows.length);
    expect(r.failed.bookedAfterRetry).toBe(r.failed.rows.filter((x) => x.outcome === 'booked_after_retry').length);
    expect(entry(r, id)).toBeUndefined();
  });

  itDb('AC-S6C-10 a retry that fails again stays failed with its attempts raised', async () => {
    const id = await pending();
    await setSwitch(ctx.app, 'core', 'timeout');
    expect((await approveBooking(id)).status).toBe(503);
    await setSwitch(ctx.app, 'core', 'malformed');
    expect((await retry(id)).status).toBe(503);
    await setSwitch(ctx.app, 'core', 'off');
    const stored = await bookingRow(id);
    expect(stored.attempts).toBeGreaterThan(3);
    const r = await read();
    expect(r.failed.rows.find((x) => x.applicationId === id)).toEqual({
      applicationId: id, applicantName: 'Test Applicant', status: 'Booking failed', attempts: stored.attempts, lastFailureReason: 'The core sent a reply that could not be read', outcome: 'still_failed',
    });
    expect(r.failed.stillFailed).toBe(r.failed.rows.filter((x) => x.outcome === 'still_failed').length);
    const queue = await call(ctx, 'get', '/queues/booking-failed', ctx.tokens.marco);
    expect(queue.body.some((x: { applicationId: string }) => x.applicationId === id)).toBe(true);
  });

  itDb('AC-S6C-12 reading the report changes nothing', async () => {
    const failed = await testing.createApplicationInStatus(ctx.ds, { status: 'Booking failed', applicantId: await newApplicant(ctx), failedBooking: { key: `k-${randomUUID()}` } });
    await booked();
    const lapsed = await testing.createApplicationInStatus(ctx.ds, { status: 'Auto-approved', applicantId: await newApplicant(ctx) });
    await q(`UPDATE applications SET offer_expires_at = now() - interval '2 days' WHERE id = $1`, [lapsed]);
    const snapshot = async () => {
      const tables: { table_name: string }[] = await q(`SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' AND table_type = 'BASE TABLE' ORDER BY 1`);
      const counts: Record<string, number> = {};
      for (const t of tables) counts[t.table_name] = Number((await q(`SELECT count(*)::int AS n FROM "${t.table_name}"`))[0].n);
      const updated = await q(`SELECT id, updated_at::text AS u, status FROM applications ORDER BY id`);
      return { counts, updated };
    };
    const before = await snapshot();
    await read('marco');
    await read('ella');
    expect(await snapshot()).toEqual(before);
    expect(await statusOf(ctx, lapsed)).toBe('Auto-approved');
    expect(await statusOf(ctx, failed)).toBe('Booking failed');
  });

  itDb('AC-S6C-13 the report is labelled and carries no more personal data than the queue shows (the applicant name, never a key, note or user name)', async () => {
    const id = await booked();
    await q(`DELETE FROM sim_disbursements WHERE application_id = $1`, [id]);
    const res = await call(ctx, 'get', ROUTE, ctx.tokens.ella);
    const body = res.body as BookingReconciliationDto;
    expect(body.simulated).toBe(true);
    expect(body.basis).toMatch(/our own stored records/);
    expect(body.basis).toMatch(/not a comparison with the core/);
    expect(Object.keys(body).sort()).toEqual(['basis', 'checked', 'consistent', 'failed', 'generatedAt', 'mismatches', 'simulated']);
    for (const m of body.mismatches) expect(Object.keys(m).sort()).toEqual(['applicantName', 'applicationId', 'findings', 'status']);
    for (const m of body.failed.rows) expect(Object.keys(m).sort()).toEqual(['applicantName', 'applicationId', 'attempts', 'lastFailureReason', 'outcome', 'status']);
    const own = await q(`SELECT p.name AS v FROM applications a JOIN applicants p ON p.id = a.applicant_id WHERE a.id = $1`, [id]);
    expect(body.mismatches.find((m) => m.applicationId === id)?.applicantName).toBe(own[0].v);
    const text = JSON.stringify(body);
    const names: { v: string }[] = [
      ...(await q(`SELECT full_name AS v FROM users`)),
      ...(await q(`SELECT username AS v FROM users`)),
      ...(await q(`SELECT idempotency_key AS v FROM booking_requests WHERE idempotency_key IS NOT NULL`)),
      ...(await q(`SELECT idempotency_key AS v FROM sim_loan_accounts`)),
      ...(await q(`SELECT actor_name AS v FROM case_history`)),
    ];
    expect(names.length).toBeGreaterThan(5);
    for (const { v } of names) if (v.length >= 4) expect(text).not.toContain(v);
    expect(text).not.toMatch(/idempotency|note/i);
  });

  itDb('AC-S6C-14 loan ops and the supervisor can read it; every other role is refused; no token is 401', async () => {
    expect((await call(ctx, 'get', ROUTE, ctx.tokens.marco)).status).toBe(200);
    expect((await call(ctx, 'get', ROUTE, ctx.tokens.ella)).status).toBe(200);
    for (const u of ['paolo', 'rina', 'diane', 'jun', 'demo', 'celia', 'leo'] as const) {
      const token = await signIn(ctx.app, u);
      expect((await call(ctx, 'get', ROUTE, token)).status).toBe(403);
    }
    expect((await call(ctx, 'get', ROUTE)).status).toBe(401);
  });

  itDb('AC-S6C-15 no write method is accepted and nothing changes', async () => {
    const id = await booked();
    const tables = ['booking_requests', 'sim_loan_accounts', 'sim_schedule_rows', 'sim_disbursements'];
    const count = async () => Promise.all(tables.map(async (t) => Number((await q(`SELECT count(*)::int AS n FROM ${t}`))[0].n)));
    const before = await count();
    for (const m of ['post', 'put', 'patch', 'delete'] as const) {
      const res = await call(ctx, m, ROUTE, ctx.tokens.ella, m === 'delete' ? undefined : {});
      expect([404, 405]).toContain(res.status);
    }
    expect(await count()).toEqual(before);
    expect(await statusOf(ctx, id)).toBe('Booked');
  });
});
