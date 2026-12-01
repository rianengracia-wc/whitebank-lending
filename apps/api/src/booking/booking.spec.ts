import { randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import { SEED_IDS, createDataSource, testing } from '@whitebank/base';
import type { DataSource } from 'typeorm';
import request from 'supertest';
import { createTestApp, signIn } from '../test-utils';

const url = process.env.DATABASE_URL;
const itDb = testing.itWithDb;
const PROBLEM = /application\/problem\+json/;
const MONEY = /^\d+\.\d{2}$/;

describe('loan booking (HTTP, real database)', () => {
  let app: INestApplication;
  let ds: DataSource;
  let paolo: string;
  let rina: string;
  let marco: string;
  let ella: string;
  type Status = NonNullable<Parameters<typeof testing.createApplicationInStatus>[1]>['status'];

  beforeAll(async () => {
    if (!url) return;
    ds = createDataSource(url);
    await ds.initialize();
    await testing.resetAndSeed(ds);
    app = await createTestApp(url);
    [paolo, rina, marco, ella] = await Promise.all(['paolo', 'rina', 'marco', 'ella'].map((u) => signIn(app, u as 'paolo')));
  });
  afterAll(async () => {
    await app?.close();
    await ds?.destroy();
  });

  const http = () => request(app.getHttpServer());
  const make = (status: Status, extra: { amount?: string; tenorMonths?: number; preparedBy?: string } = {}) =>
    testing.createApplicationInStatus(ds, { status, ...extra });
  const accept = (id: string, token = paolo) => http().post(`/applications/${id}/accept-offer`).set('Authorization', `Bearer ${token}`);
  const prepare = (id: string, token = marco) => http().post(`/applications/${id}/booking`).set('Authorization', `Bearer ${token}`);
  const approve = (id: string, key?: string, token = ella) => {
    const r = http().post(`/applications/${id}/booking/approve`).set('Authorization', `Bearer ${token}`);
    return key === undefined ? r : r.set('Idempotency-Key', key);
  };
  const loan = (id: string, token = ella) => http().get(`/applications/${id}/loan`).set('Authorization', `Bearer ${token}`);
  const statusOf = async (id: string) => (await ds.query('SELECT status FROM applications WHERE id = $1', [id]))[0].status as string;
  const count = async (table: string, id: string) =>
    Number((await ds.query(`SELECT count(*)::int AS n FROM ${table} WHERE application_id = $1`, [id]))[0].n);
  const book = async (opts: { amount?: string; tenorMonths?: number } = {}) => {
    const id = await make('Pending booking approval', opts);
    const res = await approve(id, `k-${randomUUID()}`);
    expect(res.status).toBe(200);
    return { id, loan: res.body };
  };

  itDb('AC-F1-18 the offer shows 150000.00, 24 months and 12.00%', async () => {
    const id = await make('Auto-approved');
    const res = await accept(id);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ amount: '150000.00', tenorMonths: 24, annualRate: '0.1200', status: 'Offer accepted' });
  });

  itDb('AC-F1-18 accepting is recorded as simulated with the user and the time', async () => {
    const id = await make('Auto-approved');
    const res = await accept(id);
    expect(res.body.offerAcceptedBy).toBe(SEED_IDS.paolo);
    expect(Date.now() - Date.parse(res.body.offerAcceptedAt)).toBeLessThan(60_000);
    const [h] = await ds.query(`SELECT * FROM case_history WHERE application_id = $1 AND action = 'accept_offer'`, [id]);
    expect(h).toMatchObject({ actor_id: SEED_IDS.paolo, simulated: true, from_status: 'Auto-approved', to_status: 'Offer accepted' });
  });

  itDb('AC-F1-18 a Declined, Referred or already accepted application gives 409 and does not change', async () => {
    for (const s of ['Declined', 'Referred', 'Offer accepted'] as const) {
      const id = await make(s);
      const res = await accept(id);
      expect(res.status).toBe(409);
      expect(res.headers['content-type']).toMatch(PROBLEM);
      expect(res.body.detail).not.toContain(s); // a refused write must not reveal the case status
      expect(await statusOf(id)).toBe(s);
    }
  });

  itDb('AC-F1-19 preparing waits for approval and no loan account exists (GET loan is 404)', async () => {
    const id = await make('Offer accepted');
    const res = await prepare(id);
    expect(res.status).toBe(201);
    expect(res.body.status).toBe('Pending booking approval');
    expect(await count('booking_requests', id)).toBe(1);
    expect(await count('sim_loan_accounts', id)).toBe(0);
    expect((await loan(id)).status).toBe(404);
    expect((await prepare(id)).status).toBe(409); // twice
  });

  itDb('AC-F1-20 an Auto-approved-not-accepted or Declined application cannot be prepared (409)', async () => {
    for (const s of ['Auto-approved', 'Declined'] as const) {
      const id = await make(s);
      expect((await prepare(id)).status).toBe(409);
      expect(await statusOf(id)).toBe(s);
      expect(await count('booking_requests', id)).toBe(0);
    }
  });

  itDb('AC-F1-21 a different supervisor approves; the preparer is refused with 403 and it stays pending', async () => {
    const id = await make('Offer accepted');
    expect((await prepare(id)).status).toBe(201);
    await ds.query('UPDATE booking_requests SET prepared_by = $1 WHERE application_id = $2', [SEED_IDS.ella, id]); // the supervisor cannot prepare (A-S15A-1): she is stored as the preparer
    const refused = await approve(id, `k-${randomUUID()}`);
    expect(refused.status).toBe(403);
    expect(refused.body.detail).toMatch(/maker and checker/i);
    expect(await statusOf(id)).toBe('Pending booking approval');
    expect(await count('sim_loan_accounts', id)).toBe(0);

    const ok = await make('Pending booking approval'); // prepared by marco
    expect((await approve(ok, `k-${randomUUID()}`)).status).toBe(200);
  });

  itDb('AC-F1-22 approval books the loan: Booked, account number, loan readable with its schedule', async () => {
    const { id, loan: l } = await book();
    expect(await statusOf(id)).toBe('Booked');
    const read = await loan(id, paolo);
    expect(read.status).toBe(200);
    expect(read.body).toEqual(l);
    expect(read.body.accountNumber).toMatch(/^SIM-/);
    expect(read.body.schedule).toHaveLength(24);
    const [b] = await ds.query('SELECT * FROM booking_requests WHERE application_id = $1', [id]);
    expect(b).toMatchObject({ status: 'approved', approved_by: SEED_IDS.ella, loan_account_number: l.accountNumber });
    const [h] = await ds.query(`SELECT * FROM case_history WHERE application_id = $1 AND action = 'approve_booking'`, [id]);
    expect(h).toMatchObject({ actor_id: SEED_IDS.ella, simulated: true, from_status: 'Pending booking approval', to_status: 'Booked' });
    expect(JSON.stringify(h.note)).toContain(l.accountNumber);
  });

  itDb('AC-F1-23 Maria: 23 x 7061.02, last 7061.03, interest 19464.49, total 169464.49', async () => {
    const { loan: l } = await book();
    const inst = l.schedule.map((r: { instalment: string }) => r.instalment);
    expect(inst.slice(0, 23).every((i: string) => i === '7061.02')).toBe(true);
    expect(inst[23]).toBe('7061.03');
    expect(l).toMatchObject({ totalInterest: '19464.49', totalPaid: '169464.49', principal: '150000.00', tenorMonths: 24 });
    expect(l.schedule[23].balance).toBe('0.00');
  });

  for (const [amount, tenorMonths] of [['20000.00', 6], ['500000.00', 60], ['99999.99', 37], ['20000.10', 7]] as const) {
    itDb(`AC-F1-23 and AC-F1-24 ${amount} over ${tenorMonths} months reconciles to the centavo`, async () => {
      const { loan: l } = await book({ amount, tenorMonths });
      const cents = (s: string) => BigInt(s.replace('.', ''));
      type Row = { instalment: string; interest: string; principal: string; balance: string };
      const rows: Row[] = l.schedule;
      expect(rows).toHaveLength(tenorMonths);
      const paid = rows.reduce((a, r) => a + cents(r.instalment), 0n);
      const interest = rows.reduce((a, r) => a + cents(r.interest), 0n);
      expect(paid).toBe(cents(amount) + interest);
      expect(l.totalPaid).toBe(`${paid / 100n}.${String(paid % 100n).padStart(2, '0')}`);
      expect(rows[rows.length - 1].balance).toBe('0.00');
      expect(l.principal).toBe(amount);
    });
  }

  itDb('AC-F1-24 amounts are decimal strings in the application, loan, schedule and disbursement', async () => {
    const { id, loan: l } = await book({ amount: '20000.10', tenorMonths: 7 });
    const strings = [l.principal, l.totalInterest, l.totalPaid, l.disbursement.amount, ...l.schedule.flatMap((r: Record<string, unknown>) => [r.instalment, r.interest, r.principal, r.balance])];
    for (const s of strings) {
      expect(typeof s).toBe('string');
      expect(s).toMatch(MONEY);
    }
    expect(l.disbursement.amount).toBe('20000.10');
    const a = await ds.query('SELECT 1 FROM applications WHERE id = $1', [id]);
    expect(a).toHaveLength(1);
    const dto = (await accept(await make('Auto-approved', { amount: '20000.10', tenorMonths: 7 }))).body;
    expect(dto.amount).toBe('20000.10');
    expect(typeof dto.amount).toBe('string');
  });

  itDb('AC-F1-25 application, decision record, account, schedule total and disbursement agree and are simulated', async () => {
    const { id, loan: l } = await book();
    const [app] = await ds.query('SELECT amount FROM applications WHERE id = $1', [id]);
    const [dec] = await ds.query(`SELECT inputs FROM decision_records WHERE application_id = $1`, [id]);
    const [acc] = await ds.query('SELECT principal, application_id FROM sim_loan_accounts WHERE application_id = $1', [id]);
    const [dis] = await ds.query('SELECT amount, application_id FROM sim_disbursements WHERE application_id = $1', [id]);
    expect(app.amount).toBe('150000.00');
    expect(dec.inputs.application.amount).toBe('150000.00');
    expect(acc).toEqual({ principal: '150000.00', application_id: id });
    expect(dis).toEqual({ amount: '150000.00', application_id: id });
    const principalSum = l.schedule.reduce((a: bigint, r: { principal: string }) => a + BigInt(r.principal.replace('.', '')), 0n);
    expect(principalSum).toBe(15000000n);
    expect(l.simulated).toBe(true);
    expect(l.disbursement).toMatchObject({ simulated: true, amount: '150000.00', status: 'released' });
  });

  itDb('AC-F1-26 a replay returns the original with one account and one disbursement', async () => {
    const id = await make('Pending booking approval');
    const key = `k-${randomUUID()}`;
    const first = await approve(id, key);
    const again = await approve(id, key);
    expect(again.status).toBe(200);
    expect(again.body).toEqual(first.body);
    expect(await count('sim_loan_accounts', id)).toBe(1);
    expect(await count('sim_disbursements', id)).toBe(1);
    expect(Number((await ds.query(`SELECT count(*)::int n FROM case_history WHERE application_id = $1 AND action = 'approve_booking'`, [id]))[0].n)).toBe(1);
  });

  itDb('AC-F1-26 ten simultaneous identical approvals book once with identical results', async () => {
    const id = await make('Pending booking approval');
    const key = `k-${randomUUID()}`;
    const results = await Promise.all(Array.from({ length: 10 }, () => approve(id, key)));
    expect(results.map((r) => r.status)).toEqual(Array(10).fill(200));
    for (const r of results) expect(r.body).toEqual(results[0].body);
    expect(await count('sim_loan_accounts', id)).toBe(1);
    expect(await count('sim_disbursements', id)).toBe(1);
    const [{ n }] = await ds.query(
      `SELECT count(*)::int n FROM sim_schedule_rows WHERE account_id IN (SELECT id FROM sim_loan_accounts WHERE application_id = $1)`,
      [id],
    );
    expect(n).toBe(24);
  });

  itDb('AC-F1-26 a missing key gives 422 with a field error and nothing changes', async () => {
    const id = await make('Pending booking approval');
    const res = await approve(id);
    expect(res.status).toBe(422);
    expect(res.headers['content-type']).toMatch(PROBLEM);
    expect(res.body.errors[0].field).toBe('Idempotency-Key');
    expect(await statusOf(id)).toBe('Pending booking approval');
    expect(await count('sim_loan_accounts', id)).toBe(0);
  });

  itDb('AC-F1-26 a key already used for another application gives 409 and creates nothing for the second', async () => {
    const key = `k-${randomUUID()}`;
    const first = await make('Pending booking approval');
    expect((await approve(first, key)).status).toBe(200);
    const second = await make('Pending booking approval');
    const res = await approve(second, key);
    expect(res.status).toBe(409);
    expect(await statusOf(second)).toBe('Pending booking approval');
    expect(await count('sim_loan_accounts', second)).toBe(0);
    expect(await count('sim_disbursements', second)).toBe(0);
  });

  itDb('AC-F1-27 a new key on a booked application gives 409 and nothing is created', async () => {
    const id = await make('Pending booking approval');
    expect((await approve(id, `k-${randomUUID()}`)).status).toBe(200);
    const res = await approve(id, `k-${randomUUID()}`);
    expect(res.status).toBe(409);
    expect(await count('sim_loan_accounts', id)).toBe(1);
    expect(await count('sim_disbursements', id)).toBe(1);
  });

  itDb('AC-F1-03 the loan officer and the approver cannot prepare or approve; loan ops cannot approve or accept (403)', async () => {
    const offer = await make('Auto-approved');
    const accepted = await make('Offer accepted');
    const pending = await make('Pending booking approval');
    const key = `k-${randomUUID()}`;
    const refusals = [
      await prepare(accepted, paolo),
      await prepare(accepted, rina),
      await approve(pending, key, paolo),
      await approve(pending, key, rina),
      await approve(pending, key, marco),
      await accept(offer, marco),
      await accept(offer, rina),
      await accept(offer, ella),
    ];
    for (const r of refusals) expect(r.status).toBe(403);
    expect(await statusOf(offer)).toBe('Auto-approved');
    expect(await statusOf(accepted)).toBe('Offer accepted');
    expect(await statusOf(pending)).toBe('Pending booking approval');
    expect(await count('sim_loan_accounts', pending)).toBe(0);
  });

  itDb('AC-F1-03 loan ops cannot read a loan before Offer accepted (403), and an unsigned call gets 401', async () => {
    const id = await make('Auto-approved');
    expect((await loan(id, marco)).status).toBe(403);
    expect((await loan(id, paolo)).status).toBe(404);
    expect((await http().get(`/applications/${id}/loan`)).status).toBe(401);
  });
});
