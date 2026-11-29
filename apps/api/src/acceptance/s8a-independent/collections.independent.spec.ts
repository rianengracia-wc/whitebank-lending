/**
 * S8a independent acceptance tests (collections core), written from docs/acceptance/s8a-collections-core.md and the frozen
 * contracts only. Manila is UTC+8, so a Manila time is the UTC time minus eight hours.
 */
import { INestApplication } from '@nestjs/common';
import * as base from '@whitebank/base';
import { CollectionsClock, SIM_DELINQUENT_LOANS, TENANT_ID, createDataSource, seed } from '@whitebank/base';
import { ROLE_ACTIONS } from '@whitebank/core';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { createTestApp, resetSwitches, setSwitch, signIn } from '../../test-utils';

// Response bodies are read loosely: the contract types are checked by the API's own typecheck.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Json = Record<string, any>;

const URL_ = process.env.DATABASE_URL;
// A skipped database suite must never read as a pass in CI (ES-7).
const describeDb = (name: string, fn: () => void): void => {
  if (URL_) return void describe(name, fn);
  if (process.env.CI === 'true') return void describe(name, () => it('needs DATABASE_URL', () => { throw new Error('DATABASE_URL is required when CI is true'); }));
  describe.skip(name, fn);
};
const OTHER_USERS = ['paolo', 'rina', 'carlos', 'marco', 'ella', 'diane', 'demo', 'celia', 'leo'] as const;

// 12:00 Manila on 2026-12-01
const NOON = '2026-12-01T04:00:00Z';
const TODAY = '2026-12-01';
/** UTC instant for a Manila wall-clock time on a day, e.g. manila('2026-12-01', '07:59'). */
const manila = (day: string, hhmm: string) => new Date(new Date(`${day}T${hhmm}:00Z`).getTime() - 8 * 3_600_000).toISOString();
const addDays = (day: string, n: number) => new Date(new Date(`${day}T00:00:00Z`).getTime() + n * 86_400_000).toISOString().slice(0, 10);

describeDb('S8a independent: collections core', () => {
  let app: INestApplication;
  let ds: DataSource;
  let jun: string;
  const tokens: Record<string, string> = {};
  const clock = () => app.get(CollectionsClock, { strict: false });

  const api = (method: 'get' | 'post' | 'put', path: string, token?: string) => {
    const r = request(app.getHttpServer())[method](path);
    return token ? r.set('Authorization', `Bearer ${token}`) : r;
  };
  const load = (token = jun) => api('post', '/collections/feed/load', token).send({});
  const queue = async (q = '') => (await api('get', `/collections/queue${q}`, jun)).body.items as Json[];
  const caseId = async (acct: string) => (await queue()).find((c) => c.accountNumber === acct)!.id as string;
  const detail = async (id: string) => (await api('get', `/collections/cases/${id}`, jun)).body as Json;
  const contact = (id: string, body: Json, token = jun) => api('post', `/collections/cases/${id}/contacts`, token).send(body);
  const count = async (table: string) => Number((await ds.query(`SELECT count(*)::int AS n FROM ${table}`))[0].n);
  const ok = (status: number) => expect([200, 201]).toContain(status);
  const problem = (res: request.Response, status: number, code?: string) => {
    expect(res.status).toBe(status);
    expect(res.headers['content-type']).toMatch(/application\/problem\+json/);
    if (code) expect(res.body.code).toBe(code);
  };
  const fieldError = (res: request.Response, field: string) => {
    problem(res, 422);
    expect((res.body.errors as Array<{ field: string }>).map((e) => e.field)).toContain(field);
  };
  const loans = async (rows: Array<[string, string, number, string, string]>) => {
    await ds.query('DELETE FROM sim_delinquent_loans');
    for (const [acct, name, dpd, overdue, balance] of rows) {
      await ds.query(
        `INSERT INTO sim_delinquent_loans (tenant_id, account_number, borrower_name, days_past_due, overdue_amount, outstanding_balance) VALUES ($1,$2,$3,$4,$5,$6)`,
        [TENANT_ID, acct, name, dpd, overdue, balance],
      );
    }
  };
  const seedLoans = () => loans(SIM_DELINQUENT_LOANS.map((l) => [l.accountNumber, l.borrowerName, l.daysPastDue, l.overdueAmount, l.outstandingBalance]));
  const counts = async () => ({
    cases: await ds.query('SELECT * FROM collection_cases ORDER BY account_number'),
    history: await count('collection_case_history'),
    contacts: await count('collection_contacts'),
    promises: await count('collection_promises'),
  });

  beforeAll(async () => {
    ds = createDataSource(URL_!);
    await ds.initialize();
    await base.testing.resetAndSeed(ds);
    app = await createTestApp(URL_!);
    jun = await signIn(app, 'jun');
    for (const u of OTHER_USERS) tokens[u] = await signIn(app, u);
  });
  afterAll(async () => {
    clock().set(null);
    await ds?.destroy();
    await app?.close();
  });
  beforeEach(async () => {
    await ds.query('TRUNCATE collection_case_history, collection_promises, collection_contacts, collection_cases RESTART IDENTITY CASCADE');
    await ds.query(`DELETE FROM collections_config WHERE version <> 'v1'`);
    await seedLoans();
    await resetSwitches(app);
    clock().set(NOON);
  });

  // ---------------- Feed, buckets, overview ----------------
  it('AC-S8A-01 a load creates one case per delinquent loan, Teresa in 31-60', async () => {
    ok((await load()).status);
    const items = await queue();
    expect(items).toHaveLength(4);
    expect(await count('collection_cases')).toBe(4);
    const teresa = items.find((c) => c.accountNumber === 'SIM-D-0002')!;
    expect(teresa).toMatchObject({ borrowerName: 'Teresa Villanueva', daysPastDue: 34, overdueAmount: '8400.50', outstandingBalance: '48000.00', bucket: '31-60' });
    const gabriel = items.find((c) => c.accountNumber === 'SIM-D-0001')!;
    expect(gabriel).toMatchObject({ borrowerName: 'Gabriel Cruz', daysPastDue: 12, overdueAmount: '3250.00', outstandingBalance: '61500.00', bucket: '1-30' });
    expect(items.find((c) => c.accountNumber === 'SIM-D-0004')!.bucket).toBe('90+');
  });

  it('AC-S8A-02 bucket edges 1/30/31/60/61/90/91', async () => {
    const dpds = [1, 30, 31, 60, 61, 90, 91];
    await loans(dpds.map((d) => [`E-${d}`, `Edge ${d}`, d, '1.00', '100.00']));
    ok((await load()).status);
    const byAcct = Object.fromEntries((await queue()).map((c) => [c.accountNumber, c.bucket]));
    expect(dpds.map((d) => byAcct[`E-${d}`])).toEqual(['1-30', '1-30', '31-60', '31-60', '61-90', '61-90', '90+']);
  });

  it('AC-S8A-03 the overview sums overdue amounts exactly as decimal strings', async () => {
    await loans([
      ['O-1', 'A', 5, '0.10', '100.00'],
      ['O-2', 'B', 6, '0.20', '100.00'], // 0.1 + 0.2 is 0.30000000000000004 as floats
      ['O-3', 'C', 40, '1234567890123.45', '9999999999999.99'],
      ['O-4', 'D', 41, '0.01', '100.00'],
      ['O-5', 'E', 120, '99.99', '1000.00'],
    ]);
    ok((await load()).status);
    const res = await api('get', '/collections/overview', jun);
    expect(res.status).toBe(200);
    const b = Object.fromEntries((res.body.buckets as Array<{ bucket: string }>).map((x) => [x.bucket, x]));
    expect(b['1-30']).toMatchObject({ cases: 2, overdueTotal: '0.30' });
    expect(b['31-60']).toMatchObject({ cases: 2, overdueTotal: '1234567890123.46' });
    expect(b['90+']).toMatchObject({ cases: 1, overdueTotal: '99.99' });
    for (const x of res.body.buckets) expect(typeof x.overdueTotal).toBe('string');
  });

  it('AC-S8A-06 overview, queue, case and load result are labelled simulated', async () => {
    const l = await load();
    ok(l.status);
    expect(l.body.simulated).toBe(true);
    const ov = await api('get', '/collections/overview', jun);
    expect(ov.body.simulated).toBe(true);
    const q = await api('get', '/collections/queue', jun);
    expect(q.body.simulated).toBe(true);
    for (const row of q.body.items) expect(row.simulated).toBe(true);
    const c = await detail(q.body.items[0].id);
    expect(c.simulated).toBe(true);
    expect(c.history.length).toBeGreaterThan(0);
    for (const h of c.history) expect(h.simulated).toBe(true);
    expect(await ds.query('SELECT 1 FROM collection_cases WHERE simulated = false')).toHaveLength(0);
  });

  // ---------------- Queue ----------------
  it('AC-S8A-07 the queue is most days past due first and filterable by bucket; an unknown bucket is rejected', async () => {
    ok((await load()).status);
    expect((await queue()).map((c) => c.daysPastDue)).toEqual([120, 75, 34, 12]);
    const f = await queue('?bucket=31-60');
    expect(f.map((c) => c.accountNumber)).toEqual(['SIM-D-0002']);
    const nine = await api('get', '/collections/queue').query({ bucket: '90+' }).set('Authorization', `Bearer ${jun}`);
    expect(nine.status).toBe(200);
    expect((nine.body.items as Array<{ accountNumber: string }>).map((c) => c.accountNumber)).toEqual(['SIM-D-0004']);
    const bad = await api('get', '/collections/queue?bucket=45-50', jun);
    fieldError(bad, 'bucket');
    expect(bad.body.items).toBeUndefined();
  });

  // ---------------- Contact log ----------------
  it('AC-S8A-09 a contact is logged with collector, server time, channel, outcome, note and config version', async () => {
    ok((await load()).status);
    const id = await caseId('SIM-D-0002');
    const res = await contact(id, { channel: 'call', outcome: 'reached', note: 'Spoke to her' });
    ok(res.status);
    const c = await detail(id);
    expect(c.contacts).toHaveLength(1);
    expect(c.contacts[0]).toMatchObject({ channel: 'call', outcome: 'reached', note: 'Spoke to her', collectorName: 'Jun Ramos', configVersion: 'v1' });
    expect(new Date(c.contacts[0].occurredAt).toISOString()).toBe(new Date(NOON).toISOString());
    // a note of exactly 1,000 characters is accepted
    const other = await caseId('SIM-D-0003');
    ok((await contact(other, { channel: 'sms', outcome: 'no_answer', note: 'x'.repeat(1000) })).status);
  });

  it('AC-S8A-09 invalid contacts are rejected with a field error and nothing is stored', async () => {
    ok((await load()).status);
    const id = await caseId('SIM-D-0002');
    fieldError(await contact(id, { channel: 'pigeon', outcome: 'reached', note: 'n' }), 'channel');
    fieldError(await contact(id, { channel: 'call', outcome: 'shrugged', note: 'n' }), 'outcome');
    fieldError(await contact(id, { channel: 'call', note: 'n' }), 'outcome');
    fieldError(await contact(id, { outcome: 'reached', note: 'n' }), 'channel');
    fieldError(await contact(id, { channel: 'call', outcome: 'reached', note: 'x'.repeat(1001) }), 'note');
    expect(await count('collection_contacts')).toBe(0);
    expect(await count('collection_promises')).toBe(0);
  });

  // ---------------- Promise to pay ----------------
  it('AC-S8A-11 a promise to pay is stored Open and linked to its contact', async () => {
    ok((await load()).status);
    const id = await caseId('SIM-D-0002');
    ok((await contact(id, { channel: 'call', outcome: 'promise_to_pay', note: 'Will pay', promiseAmount: '5000.00', promiseDate: addDays(TODAY, 3) })).status);
    const c = await detail(id);
    expect(c.contacts).toHaveLength(1);
    expect(c.promises).toHaveLength(1);
    expect(c.promises[0]).toMatchObject({ amount: '5000.00', dueDate: addDays(TODAY, 3), status: 'open', contactId: c.contacts[0].id });
    expect((await queue()).find((r) => r.id === id)!.openPromise).toEqual({ amount: '5000.00', dueDate: addDays(TODAY, 3) });
    // boundaries accepted: amount equal to the balance with a date 30 days ahead; today's date with the smallest amount
    ok((await contact(await caseId('SIM-D-0003'), { channel: 'call', outcome: 'promise_to_pay', note: 'n', promiseAmount: '92750.25', promiseDate: addDays(TODAY, 30) })).status);
    ok((await contact(await caseId('SIM-D-0001'), { channel: 'call', outcome: 'promise_to_pay', note: 'n', promiseAmount: '0.01', promiseDate: TODAY })).status);
  });

  it('AC-S8A-11 invalid promises are rejected and neither contact nor promise is stored', async () => {
    ok((await load()).status);
    const id = await caseId('SIM-D-0002'); // balance 48000.00
    const base = { channel: 'call', outcome: 'promise_to_pay', note: 'n', promiseAmount: '5000.00', promiseDate: addDays(TODAY, 3) };
    const bad: Array<[Json, string]> = [
      [{ ...base, promiseAmount: undefined }, 'promiseAmount'],
      [{ ...base, promiseDate: undefined }, 'promiseDate'],
      [{ ...base, promiseAmount: '0.00' }, 'promiseAmount'],
      [{ ...base, promiseAmount: '5000.123' }, 'promiseAmount'],
      [{ ...base, promiseAmount: 5000 }, 'promiseAmount'],
      [{ ...base, promiseAmount: '48000.01' }, 'promiseAmount'],
      [{ ...base, promiseDate: addDays(TODAY, -1) }, 'promiseDate'],
      [{ ...base, promiseDate: addDays(TODAY, 31) }, 'promiseDate'],
    ];
    for (const [body, field] of bad) fieldError(await contact(id, body), field);
    expect(await count('collection_contacts')).toBe(0);
    expect(await count('collection_promises')).toBe(0);
  });

  // ---------------- Contact rules ----------------
  it('AC-S8A-14 a call at 22:30 Manila is refused with the hours message and nothing is stored', async () => {
    ok((await load()).status);
    const id = await caseId('SIM-D-0002');
    clock().set(manila(TODAY, '22:30'));
    const res = await contact(id, { channel: 'call', outcome: 'reached', note: 'n' });
    problem(res, 422, 'CONTACT_OUTSIDE_HOURS');
    expect(res.body.detail).toBe('Contacts are allowed from 08:00 to 19:00 (Asia/Manila). It is 22:30 now.');
    expect(await count('collection_contacts')).toBe(0);
  });

  it('AC-S8A-15 hour edges: 07:59 refused, 08:00 allowed, 18:59 allowed, 19:00 refused', async () => {
    ok((await load()).status);
    const cases = ['SIM-D-0001', 'SIM-D-0002', 'SIM-D-0003', 'SIM-D-0004'];
    const edges: Array<[string, number]> = [['07:59', 422], ['08:00', 201], ['18:59', 201], ['19:00', 422]];
    for (let i = 0; i < edges.length; i++) {
      clock().set(manila(TODAY, edges[i][0]));
      const res = await contact(await caseId(cases[i]), { channel: 'call', outcome: 'reached', note: 'n' });
      if (edges[i][1] === 422) problem(res, 422, 'CONTACT_OUTSIDE_HOURS');
      else ok(res.status);
    }
    expect(await count('collection_contacts')).toBe(2);
  });

  it('AC-S8A-16 one contact per Manila day and three in a rolling 7 days', async () => {
    ok((await load()).status);
    const id = await caseId('SIM-D-0002');
    const body = { channel: 'call', outcome: 'reached', note: 'n' };
    clock().set(manila(TODAY, '18:59'));
    ok((await contact(id, body)).status);
    clock().set(manila(TODAY, '18:59'));
    const same = await contact(id, { ...body, channel: 'email' });
    problem(same, 422, 'CONTACT_FREQUENCY_LIMIT');
    expect(JSON.stringify(same.body)).toContain('This case already has 1 contact today; the limit is 1 per day.');
    expect(await count('collection_contacts')).toBe(1);
    // 13 hours later is the next Manila calendar day, so it is allowed
    clock().set(manila(addDays(TODAY, 1), '08:00'));
    ok((await contact(id, body)).status);
    clock().set(manila(addDays(TODAY, 2), '10:00'));
    ok((await contact(id, body)).status);
    clock().set(manila(addDays(TODAY, 3), '10:00'));
    const fourth = await contact(id, body);
    problem(fourth, 422, 'CONTACT_FREQUENCY_LIMIT');
    expect(JSON.stringify(fourth.body)).toContain('This case already has 3 contacts in the last 7 days; the limit is 3.');
    expect(await count('collection_contacts')).toBe(3);
    // once all three are outside the rolling window a contact is allowed again
    clock().set(manila(addDays(TODAY, 11), '10:00'));
    ok((await contact(id, body)).status);
    expect(await count('collection_contacts')).toBe(4);
  });

  // ---------------- Daily trigger ----------------
  it('AC-S8A-23 the daily trigger loads once per Manila day and records system history', async () => {
    // The acceptance file names the entry point: CollectionsService.tick(now), exported from @whitebank/base.
    const trigger = app.get(base.CollectionsService, { strict: false });
    await trigger.tick(new Date(manila(TODAY, '09:00')));
    expect(await count('collection_cases')).toBe(4);
    const sys = await ds.query(`SELECT count(*)::int AS n FROM collection_case_history WHERE kind='opened' AND actor_type='system'`);
    expect(sys[0].n).toBe(4);
    const hist = await count('collection_case_history');
    await ds.query(`UPDATE sim_delinquent_loans SET days_past_due = 40 WHERE account_number = 'SIM-D-0002'`);
    await trigger.tick(new Date(manila(TODAY, '15:00')));
    expect(await count('collection_case_history')).toBe(hist);
    expect((await queue()).find((c) => c.accountNumber === 'SIM-D-0002')!.daysPastDue).toBe(34);
    await trigger.tick(new Date(manila(addDays(TODAY, 1), '09:00')));
    expect((await queue()).find((c) => c.accountNumber === 'SIM-D-0002')!.daysPastDue).toBe(40);
  });

  // ---------------- Configuration ----------------
  it('AC-S8A-24 a later config version applies to new loads and contacts; stored contacts keep v1', async () => {
    ok((await load()).status);
    expect((await detail(await caseId('SIM-D-0002'))).configVersion).toBe('v1');
    const early = await caseId('SIM-D-0003');
    ok((await contact(early, { channel: 'call', outcome: 'reached', note: 'v1 contact' })).status);
    const before = (await ds.query('SELECT * FROM collection_contacts'))[0];
    await ds.query(`INSERT INTO collections_config (tenant_id, version, config) VALUES ($1, 'v2', $2)`, [
      TENANT_ID,
      JSON.stringify({ version: 'v2', bucketBounds: [20, 40, 80], contactRules: { startHour: 6, endHour: 23, maxPerDay: 1, maxPerWindow: 3, windowDays: 7 }, promise: { maxDaysAhead: 30 } }),
    ]);
    ok((await load()).status);
    const teresa = await detail(await caseId('SIM-D-0002'));
    expect(teresa).toMatchObject({ configVersion: 'v2', bucket: '21-40' }); // 34 days: 31-60 under v1, 21-40 under v2
    clock().set(manila(TODAY, '22:30')); // refused under v1, allowed under v2 hours (06:00 to 23:00)
    ok((await contact(await caseId('SIM-D-0001'), { channel: 'call', outcome: 'reached', note: 'v2 contact' })).status);
    const rows = await ds.query('SELECT * FROM collection_contacts ORDER BY occurred_at');
    expect(rows.map((r: { config_version: string }) => r.config_version).sort()).toEqual(['v1', 'v2']);
    const after = rows.find((r: { id: string }) => r.id === before.id);
    expect(after).toEqual(before);
  });

  // ---------------- History ----------------
  it('AC-S8A-25 the case history shows opened, contact, promise recorded and promise broken in order, and is append-only', async () => {
    ok((await load()).status);
    const id = await caseId('SIM-D-0002');
    ok((await contact(id, { channel: 'call', outcome: 'promise_to_pay', note: 'secret note text', promiseAmount: '5000.00', promiseDate: addDays(TODAY, 2) })).status);
    clock().set(manila(addDays(TODAY, 3), '09:00')); // after the promised date, loan still in the feed
    ok((await load()).status);
    const h = (await detail(id)).history as Json[];
    expect(h.map((e) => e.kind)).toEqual(['opened', 'contact', 'promise_recorded', 'promise_broken']);
    for (const e of h) {
      expect(e.simulated).toBe(true);
      expect(Number.isNaN(Date.parse(e.occurredAt))).toBe(false);
    }
    expect(h[1]).toMatchObject({ actorType: 'user', actorName: 'Jun Ramos' });
    expect(h[2]).toMatchObject({ actorType: 'user', actorName: 'Jun Ramos' });
    expect(JSON.stringify(h[1].detail)).not.toContain('secret note text'); // the history holds the contact id and the outcome, never the note
    const stamps = h.map((e) => Date.parse(e.occurredAt));
    expect([...stamps].sort((a, b) => a - b)).toEqual(stamps);
    await expect(ds.query(`UPDATE collection_case_history SET kind = 'x'`)).rejects.toThrow();
    await expect(ds.query('DELETE FROM collection_case_history')).rejects.toThrow();
    expect((await detail(id)).history).toHaveLength(4);
  });

  // ---------------- Feed failure switch ----------------
  it.each(['outage', 'malformed'])('AC-S8A-27 a %s feed answers 503 and changes nothing; the next load after clearing works', async (mode) => {
    ok((await load()).status);
    const id = await caseId('SIM-D-0002');
    ok((await contact(id, { channel: 'call', outcome: 'promise_to_pay', note: 'n', promiseAmount: '100.00', promiseDate: addDays(TODAY, 2) })).status);
    const before = await counts();
    await ds.query(`UPDATE sim_delinquent_loans SET days_past_due = 40 WHERE account_number = 'SIM-D-0002'`);
    await ds.query(`DELETE FROM sim_delinquent_loans WHERE account_number = 'SIM-D-0003'`);
    const set = await setSwitch(app, 'delinquency_feed', mode);
    expect(set.status).toBe(200);
    const res = await load();
    problem(res, 503);
    expect(String(res.body.detail ?? '').length).toBeGreaterThan(0);
    expect(await counts()).toEqual(before);
    await setSwitch(app, 'delinquency_feed', 'off');
    ok((await load()).status);
    expect((await detail(id)).daysPastDue).toBe(40);
    expect((await ds.query(`SELECT status FROM collection_cases WHERE account_number='SIM-D-0003'`))[0].status).toBe('cured');
  });

  it('AC-S8A-27 only the demo operator sets the feed switch, and an unknown mode is rejected', async () => {
    for (const who of ['jun', 'paolo', 'rina', 'marco', 'diane']) {
      const t = who === 'jun' ? jun : tokens[who];
      const res = await request(app.getHttpServer()).put('/dev/simulators/delinquency_feed').set('Authorization', `Bearer ${t}`).send({ mode: 'outage' });
      expect(res.status).toBe(403);
    }
    const bad = await request(app.getHttpServer()).put('/dev/simulators/delinquency_feed').set('Authorization', `Bearer ${tokens.demo}`).send({ mode: 'bogus' });
    expect([400, 422]).toContain(bad.status);
    ok((await load()).status); // the switch is still off
  });

  // ---------------- Access ----------------
  it('AC-S8A-18 every other role gets 403 on every collections route and nothing changes; no token gets 401', async () => {
    for (const u of OTHER_USERS) {
      problem(await load(tokens[u]), 403);
      expect(await count('collection_cases')).toBe(0);
    }
    ok((await load()).status);
    const id = await caseId('SIM-D-0002');
    const body = { channel: 'call', outcome: 'promise_to_pay', note: 'n', promiseAmount: '100.00', promiseDate: addDays(TODAY, 2) };
    for (const u of OTHER_USERS) {
      const t = tokens[u];
      for (const path of ['/collections/overview', '/collections/queue', `/collections/cases/${id}`]) expect((await api('get', path, t)).status).toBe(403);
      expect((await contact(id, body, t)).status).toBe(403);
    }
    expect(await count('collection_contacts')).toBe(0);
    expect(await count('collection_promises')).toBe(0);
    for (const path of ['/collections/overview', '/collections/queue', `/collections/cases/${id}`]) expect((await api('get', path)).status).toBe(401);
    expect((await api('post', '/collections/feed/load').send({})).status).toBe(401);
    expect((await api('post', `/collections/cases/${id}/contacts`).send(body)).status).toBe(401);
    const me = await api('get', '/auth/me', jun);
    expect(me.status).toBe(200);
    expect(me.body.role).toBe('collections');
  });

  it('AC-S8A-19 the Collections role has no access to applications, decisions, bookings, approvals or compliance, and existing roles are unchanged', async () => {
    const some = '11111111-1111-4111-8111-111111111111';
    const routes: Array<['get' | 'post', string]> = [
      ['get', '/applications'], ['post', '/applications'], ['get', `/applications/${some}`], ['get', `/applications/${some}/decision`],
      ['post', `/applications/${some}/booking`], ['post', `/applications/${some}/booking/approve`], ['post', `/applications/${some}/approval`],
      ['post', `/applications/${some}/decline`], ['get', '/queues/compliance'], ['get', `/applications/${some}/compliance`],
      ['get', '/queues/approval'], ['get', '/queues/referral'], ['get', '/queues/booking-failed'], ['get', '/reports/funnel'],
    ];
    for (const [m, p] of routes) expect([m, p, (await api(m, p, jun).send({})).status]).toEqual([m, p, 403]);
    expect(ROLE_ACTIONS.collections).toEqual(['work_collections']);
    expect(ROLE_ACTIONS).toMatchObject({
      loan_officer: ['create_application', 'accept_offer', 'view_all_applications', 'recommend', 'view_referral_queue'],
      approver: ['view_recommended_applications', 'decide_referral', 'view_approval_queue'],
      loan_ops: ['prepare_booking', 'view_accepted_applications', 'retry_booking', 'view_booking_failed_queue'],
      loan_ops_supervisor: ['prepare_booking', 'approve_booking', 'view_accepted_applications', 'view_booking_failed_queue', 'view_reports'],
      compliance: ['view_compliance_queue', 'view_compliance_detail'],
      demo_operator: ['control_simulators'],
      credit_risk_manager: ['manage_rulesets'],
      tenant_admin: ['manage_rulesets'],
    });
  });

  // ---------------- Seed ----------------
  it('AC-S8A-20 the seed adds Jun and four loans across the buckets, idempotently, unlinked to any booking', async () => {
    // Seeders are tracked and run once (s4b): the collections seeder is `collections-demo`; forget it to run it again, twice.
    await ds.query('DELETE FROM sim_delinquent_loans');
    await ds.query(`DELETE FROM seeders WHERE name = 'collections-demo'`);
    await seed(ds);
    await ds.query(`DELETE FROM seeders WHERE name = 'collections-demo'`);
    await seed(ds);
    expect(await count('sim_delinquent_loans')).toBe(4);
    expect((await ds.query(`SELECT count(*)::int AS n FROM users WHERE username='jun'`))[0].n).toBe(1);
    expect((await ds.query(`SELECT role, full_name FROM users WHERE username='jun'`))[0]).toMatchObject({ role: 'collections', full_name: 'Jun Ramos' });
    const rows = await ds.query('SELECT account_number, borrower_name, days_past_due FROM sim_delinquent_loans ORDER BY days_past_due');
    expect(rows.map((r: { days_past_due: number }) => r.days_past_due)).toEqual([12, 34, 75, 120]);
    expect(rows[1]).toMatchObject({ borrower_name: 'Teresa Villanueva', days_past_due: 34 });
    ok((await load()).status);
    expect((await queue()).map((c) => c.bucket).sort()).toEqual(['1-30', '31-60', '61-90', '90+']);
    expect(await count('sim_loan_accounts')).toBe(0);
    expect(await count('sim_disbursements')).toBe(0);
    expect(await count('sim_schedule_rows')).toBe(0);
  });
});
