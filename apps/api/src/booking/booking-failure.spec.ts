import { randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import { SEED_IDS, createDataSource, testing } from '@whitebank/base';
import type { DataSource } from 'typeorm';
import request from 'supertest';
import { createTestApp, resetSwitches, setSwitch, signIn } from '../test-utils';

const url = process.env.DATABASE_URL;
const itDb = testing.itWithDb;
const PROBLEM = /application\/problem\+json/;
const FAILED_DETAIL = 'The core did not confirm the booking. The application is Booking failed and is in the exception queue.';
type User = 'paolo' | 'rina' | 'marco' | 'ella' | 'diane';

describe('booking failure and safe retry (HTTP, real database)', () => {
  let app: INestApplication;
  let ds: DataSource;
  const tokens = {} as Record<User, string>;

  beforeAll(async () => {
    if (!url) return;
    ds = createDataSource(url);
    await ds.initialize();
    await testing.resetAndSeed(ds);
    app = await createTestApp(url);
    for (const u of ['paolo', 'rina', 'marco', 'ella', 'diane'] as const) tokens[u] = await signIn(app, u);
  });
  beforeEach(async () => {
    if (app) await resetSwitches(app);
  });
  afterAll(async () => {
    await app?.close();
    await ds?.destroy();
  });

  const http = () => request(app.getHttpServer());
  const approve = (id: string, key?: string, user: User = 'ella') => {
    const r = http().post(`/applications/${id}/booking/approve`).set('Authorization', `Bearer ${tokens[user]}`);
    return key === undefined ? r : r.set('Idempotency-Key', key);
  };
  const retry = (id: string, user: User = 'marco', key?: string) => {
    const r = http().post(`/applications/${id}/booking/retry`).set('Authorization', `Bearer ${tokens[user]}`);
    return key === undefined ? r : r.set('Idempotency-Key', key);
  };
  const queue = (user: User = 'marco') => http().get('/queues/booking-failed').set('Authorization', `Bearer ${tokens[user]}`);
  const pending = () => testing.createApplicationInStatus(ds, { status: 'Pending booking approval' });
  const statusOf = async (id: string) => (await ds.query('SELECT status FROM applications WHERE id = $1', [id]))[0].status as string;
  const count = async (table: string, id: string) =>
    Number((await ds.query(`SELECT count(*)::int AS n FROM ${table} WHERE application_id = $1`, [id]))[0].n);
  const history = (id: string) => ds.query(`SELECT * FROM case_history WHERE application_id = $1 ORDER BY created_at, id`, [id]);
  const request_ = async (id: string) => (await ds.query('SELECT * FROM booking_requests WHERE application_id = $1', [id]))[0];
  /** Approves with the core switched to `mode` and returns the id of the resulting Booking failed application. */
  const failed = async (mode = 'timeout', key = `k-${randomUUID()}`) => {
    const id = await pending();
    await setSwitch(app, 'core', mode);
    const res = await approve(id, key);
    expect(res.status).toBe(503);
    await setSwitch(app, 'core', 'off');
    return { id, key };
  };
  const coreRows = async (id: string) => ({
    accounts: await count('sim_loan_accounts', id),
    disbursements: await count('sim_disbursements', id),
    schedule: Number(
      (await ds.query(`SELECT count(*)::int AS n FROM sim_schedule_rows r JOIN sim_loan_accounts a ON a.id = r.account_id WHERE a.application_id = $1`, [id]))[0].n,
    ),
  });

  itDb('AC-S3-10 a core timeout leaves nothing in the core', async () => {
    const id = await pending();
    await setSwitch(app, 'core', 'timeout');
    const res = await approve(id, 'k-timeout');
    expect(res.status).toBe(503);
    expect(res.headers['content-type']).toMatch(PROBLEM);
    expect(res.body.detail).toBe(FAILED_DETAIL);
    expect(await statusOf(id)).toBe('Booking failed');
    expect(await coreRows(id)).toEqual({ accounts: 0, disbursements: 0, schedule: 0 });
    const req = await request_(id);
    expect(req).toMatchObject({ status: 'failed', attempts: 3, idempotency_key: 'k-timeout', last_failure_reason: 'The core did not answer in time' });
    expect(req.approved_by).toBe(SEED_IDS.ella);
  });

  itDb('AC-S3-10 the failed application appears in the exception queue', async () => {
    const { id, key } = await failed('outage');
    const res = await queue('marco');
    expect(res.status).toBe(200);
    const row = res.body.find((r: { applicationId: string }) => r.applicationId === id);
    expect(row).toMatchObject({ attempts: 3, lastFailureReason: 'The core could not be reached', idempotencyKeyRef: key });
    expect(row.amount).toMatch(/^\d+\.\d{2}$/);
    expect(typeof row.applicantName).toBe('string');
    expect(typeof row.tenorMonths).toBe('number');
    expect(new Date(row.lastFailedAt).toString()).not.toBe('Invalid Date');
  });

  itDb('AC-S3-15 automatic retries stop at the bound', async () => {
    const id = await pending();
    await setSwitch(app, 'core', 'outage');
    const res = await approve(id, 'k-outage');
    expect(res.status).toBe(503);
    expect(await statusOf(id)).toBe('Booking failed');
    expect((await request_(id)).attempts).toBe(3);
    const entries = (await history(id)).filter((h: { action: string }) => h.action === 'Booking attempt failed');
    expect(entries.map((h: { note: { attempt: number } }) => h.note.attempt)).toEqual([1, 2, 3]);
  });

  itDb('AC-S3-15 a failure that clears within the bound books normally', async () => {
    const id = await pending();
    await setSwitch(app, 'core', 'outage', 2);
    const res = await approve(id, 'k-transient');
    expect(res.status).toBe(200);
    expect(await statusOf(id)).toBe('Booked');
    expect(await coreRows(id)).toEqual({ accounts: 1, disbursements: 1, schedule: res.body.schedule.length });
    expect((await request_(id)).attempts).toBe(3);
  });

  itDb('AC-S3-11 a retry with the same key books once and the case, decision and core agree', async () => {
    const { id, key } = await failed('timeout');
    const res = await retry(id, 'marco');
    expect(res.status).toBe(200);
    const [a] = await ds.query('SELECT status, offered_amount, offered_tenor_months FROM applications WHERE id = $1', [id]);
    expect(a.status).toBe('Booked');
    expect(res.body.principal).toBe(a.offered_amount);
    expect(res.body.tenorMonths).toBe(a.offered_tenor_months);
    const req = await request_(id);
    expect(req).toMatchObject({ status: 'approved', idempotency_key: key, loan_account_number: res.body.accountNumber, attempts: 4 });
    expect(await coreRows(id)).toMatchObject({ accounts: 1, disbursements: 1 });
  });

  itDb('AC-S3-11 a repeated retry creates nothing new', async () => {
    const { id } = await failed('timeout');
    expect((await retry(id)).status).toBe(200);
    const second = await retry(id);
    expect(second.status).toBe(409);
    expect(await coreRows(id)).toMatchObject({ accounts: 1, disbursements: 1 });
  });

  itDb('AC-S3-11 simultaneous retries book once', async () => {
    const { id } = await failed('timeout');
    const results = await Promise.all([1, 2, 3, 4, 5].map(() => retry(id)));
    const statuses = results.map((r) => r.status).sort();
    expect(statuses).toEqual([200, 409, 409, 409, 409]);
    expect(await coreRows(id)).toMatchObject({ accounts: 1, disbursements: 1 });
  });

  itDb('AC-S3-11 a retry that fails again keeps Booking failed and counts on', async () => {
    const { id } = await failed('timeout');
    await setSwitch(app, 'core', 'malformed');
    const res = await retry(id);
    expect(res.status).toBe(503);
    expect(await statusOf(id)).toBe('Booking failed');
    const req = await request_(id);
    expect(req.attempts).toBe(4);
    expect(req.last_failure_reason).toBe('The core sent a reply that could not be read');
    expect(await coreRows(id)).toMatchObject({ accounts: 0, disbursements: 0 });
  });

  itDb('AC-S3-12 a failure after commit finds the existing account on retry', async () => {
    const id = await pending();
    await setSwitch(app, 'core', 'failure_after_commit');
    expect((await approve(id, 'k-after')).status).toBe(503);
    expect(await statusOf(id)).toBe('Booking failed');
    expect(await count('sim_loan_accounts', id)).toBe(1);
    expect(await count('sim_disbursements', id)).toBe(0);
    const [{ account_number: held }] = await ds.query('SELECT account_number FROM sim_loan_accounts WHERE application_id = $1', [id]);
    await setSwitch(app, 'core', 'off');
    const res = await retry(id);
    expect(res.status).toBe(200);
    expect(res.body.accountNumber).toBe(held);
    expect(await statusOf(id)).toBe('Booked');
    expect(await coreRows(id)).toMatchObject({ accounts: 1, disbursements: 1 });
  });

  itDb('AC-S3-12 a different idempotency key on retry is 409 and nothing changes', async () => {
    const { id } = await failed('timeout');
    const before = (await history(id)).length;
    const res = await retry(id, 'marco', 'another-key');
    expect(res.status).toBe(409);
    expect(res.headers['content-type']).toMatch(PROBLEM);
    expect(await statusOf(id)).toBe('Booking failed');
    expect((await history(id)).length).toBe(before);
    expect((await request_(id)).attempts).toBe(3);
  });

  itDb('AC-S3-21 only loan ops may retry', async () => {
    const { id } = await failed('timeout');
    const before = (await history(id)).length;
    for (const u of ['paolo', 'rina', 'ella', 'diane'] as const) expect((await retry(id, u)).status).toBe(403);
    expect(await statusOf(id)).toBe('Booking failed');
    expect((await history(id)).length).toBe(before);
    expect((await http().post(`/applications/${id}/booking/retry`)).status).toBe(401);
  });

  itDb('AC-S3-13 retry is refused outside Booking failed and unknown ids are 404', async () => {
    const booked = await pending();
    expect((await approve(booked, `k-${randomUUID()}`)).status).toBe(200);
    const others: string[] = [
      await testing.createApplicationInStatus(ds, { status: 'Approved' }),
      await pending(),
      booked,
      await testing.createApplicationInStatus(ds, { status: 'Declined' }),
    ];
    for (const id of others) {
      const before = (await history(id)).length;
      const status = await statusOf(id);
      const res = await retry(id);
      expect(res.status).toBe(409);
      expect(res.body.detail).toBe('Only a Booking failed application can be retried.');
      expect(await statusOf(id)).toBe(status);
      expect((await history(id)).length).toBe(before);
    }
    expect((await retry(randomUUID())).status).toBe(404);
    expect((await retry('not-a-uuid')).status).toBe(404);
  });

  itDb('AC-S3-14 history records actor, attempt, outcome and key for the failure and the manual retry', async () => {
    const { id, key } = await failed('timeout');
    const afterFail = await history(id);
    const attempts = afterFail.filter((h: { action: string }) => h.action === 'Booking attempt failed');
    expect(attempts).toHaveLength(3);
    for (const [i, h] of attempts.entries()) {
      expect(h.actor_id).toBe(SEED_IDS.ella);
      expect(h.note).toEqual({ attempt: i + 1, cause: 'timeout', outcome: 'failed', idempotencyKey: key });
    }
    const failedEntry = afterFail.find((h: { action: string }) => h.action === 'Booking failed');
    expect(failedEntry).toMatchObject({ from_status: 'Pending booking approval', to_status: 'Booking failed', simulated: true });

    // A refused retry adds none.
    const n = afterFail.length;
    await retry(id, 'marco', 'wrong');
    await retry(id, 'paolo');
    expect((await history(id)).length).toBe(n);

    expect((await retry(id)).status).toBe(200);
    const all = await history(id);
    const retried = all.find((h: { action: string }) => h.action === 'Booking retried');
    expect(retried.actor_id).toBe(SEED_IDS.marco);
    expect(retried.note).toEqual({ attempt: 4, outcome: 'booked', idempotencyKey: key });
    const booked = all[all.length - 1];
    expect(booked).toMatchObject({ action: 'approve_booking', from_status: 'Booking failed', to_status: 'Booked' });
  });

  itDb('AC-S3-22 the preparer cannot approve, approving a failed booking is 409, a retry keeps preparer and approver', async () => {
    const id = await pending();
    const mine = await request_(id);
    // Ella prepared this one (A27), so she cannot approve it.
    await ds.query('UPDATE booking_requests SET prepared_by = $1 WHERE application_id = $2', [SEED_IDS.ella, id]);
    const forbidden = await approve(id, 'k-self');
    expect(forbidden.status).toBe(403);
    expect(await statusOf(id)).toBe('Pending booking approval');
    await ds.query('UPDATE booking_requests SET prepared_by = $1 WHERE application_id = $2', [mine.prepared_by, id]);

    await setSwitch(app, 'core', 'outage');
    expect((await approve(id, 'k-self')).status).toBe(503);
    await setSwitch(app, 'core', 'off');
    const before = await request_(id);
    const again = await approve(id, 'k-other');
    expect(again.status).toBe(409);
    expect(await statusOf(id)).toBe('Booking failed');
    expect((await retry(id)).status).toBe(200);
    const after = await request_(id);
    expect(after.prepared_by).toBe(before.prepared_by);
    expect(after.approved_by).toBe(before.approved_by);
    expect(after.approved_by).toBe(SEED_IDS.ella);
  });

  itDb('AC-S3-23 loan ops and the supervisor read the queue, other roles are refused', async () => {
    await failed('timeout');
    expect((await queue('marco')).status).toBe(200);
    expect((await queue('ella')).status).toBe(200);
    for (const u of ['paolo', 'rina', 'diane'] as const) expect((await queue(u)).status).toBe(403);
    expect((await http().get('/queues/booking-failed')).status).toBe(401);
  });

  itDb('AC-S3-23 a booked application leaves the queue', async () => {
    const { id } = await failed('timeout');
    expect((await queue()).body.some((r: { applicationId: string }) => r.applicationId === id)).toBe(true);
    expect((await retry(id)).status).toBe(200);
    expect((await queue()).body.some((r: { applicationId: string }) => r.applicationId === id)).toBe(false);
  });

  itDb('AC-S3-26 a key is required, unique per application and at most 200 characters', async () => {
    const id = await pending();
    const none = await approve(id);
    expect(none.status).toBe(422);
    expect(none.body.errors?.[0]?.field ?? none.body.fields?.[0]?.field ?? JSON.stringify(none.body)).toContain('Idempotency-Key');
    expect(await statusOf(id)).toBe('Pending booking approval');
    expect((await approve(id, 'k'.repeat(201))).status).toBe(422);
    expect(await statusOf(id)).toBe('Pending booking approval');

    expect((await approve(id, 'k-shared')).status).toBe(200);
    const other = await pending();
    expect((await approve(other, 'k-shared')).status).toBe(409);
    expect(await statusOf(other)).toBe('Pending booking approval');
  });
});
