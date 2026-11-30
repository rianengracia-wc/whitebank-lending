/**
 * S10c independent acceptance tests for GET /reports/collections-performance (AC-RPT5-01 to 11), written from
 * docs/acceptance/s10c-portfolio-reports.md and the frozen DTOs only. Cases, contacts and promises are written straight
 * to the S8a tables (the contact log is append-only, so every contact is written once, with its final values).
 */
import { randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import { TENANT_ID, createDataSource, testing } from '@whitebank/base';
import { COLLECTIONS_REPORT_MIN_CASES } from '@whitebank/core';
import type { CollectionsPerformanceDto, CollectionsPerformanceFigures } from '@whitebank/core';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { createTestApp, signIn } from '../../test-utils';

type User = 'paolo' | 'rina' | 'carlos' | 'marco' | 'ella' | 'diane' | 'demo' | 'celia' | 'leo' | 'jun';
const URL_ = process.env.DATABASE_URL;
const itDb = testing.itWithDb;
const PROBLEM = /application\/problem\+json/;
const PATH = '/reports/collections-performance';
const ZERO_COUNTS = { cases: 0, cured: 0, contacts: 0, reached: 0, promises: 0, kept: 0, broken: 0, open: 0 };
const RATES = ['contactRate', 'promiseKeptRate', 'cureRate', 'recoveryRate'] as const;

describe('S10c independent: collections performance report', () => {
  let app: INestApplication;
  let ds: DataSource;
  const tokens = {} as Record<User, string>;
  let seq = 0;

  /** token is null for "no token" (never a default parameter, so undefined cannot send a real token). */
  const call = (method: 'get' | 'post' | 'put' | 'patch' | 'delete', path: string, token: string | null) => {
    const r = request(app.getHttpServer())[method](path);
    return token === null ? r : r.set('Authorization', `Bearer ${token}`);
  };
  const get = (query: string, token: string | null) => call('get', `${PATH}${query}`, token);
  const read = async (query = '') => {
    const res = await get(query, tokens.ella);
    expect(res.status).toBe(200);
    return res.body as CollectionsPerformanceDto;
  };

  interface MkCase { bucket?: string; overdue?: string; status?: 'open' | 'cured'; createdAt?: string; account?: string; name?: string }
  const mkCase = async (o: MkCase = {}): Promise<string> => {
    seq += 1;
    const [row] = await ds.query(
      `INSERT INTO collection_cases (tenant_id, account_number, borrower_name, days_past_due, bucket, overdue_amount, outstanding_balance, status, source, config_version, last_feed_date, created_at)
       VALUES ($1,$2,$3,10,$4,$5,'50000.00',$6,'feed','v1','2026-11-01',$7) RETURNING id`,
      [TENANT_ID, o.account ?? `ACCT-S10C-${seq}`, o.name ?? `Borrower ${seq}`, o.bucket ?? '1-30', o.overdue ?? '1000.00', o.status ?? 'open', o.createdAt ?? '2026-11-20T08:00:00Z'],
    );
    return row.id as string;
  };
  const mkContact = async (caseId: string, outcome: string, o: { note?: string | null; collector?: string } = {}): Promise<string> => {
    const [row] = await ds.query(
      `INSERT INTO collection_contacts (tenant_id, case_id, channel, outcome, note, collector_id, collector_name, occurred_at, config_version)
       VALUES ($1,$2,'call',$3,$4,$5,$6,'2026-11-21T08:00:00Z','v1') RETURNING id`,
      [TENANT_ID, caseId, outcome, o.note ?? null, randomUUID(), o.collector ?? 'Collector Fixture'],
    );
    return row.id as string;
  };
  const mkPromise = async (caseId: string, contactId: string, status: 'open' | 'kept' | 'broken') => {
    await ds.query(
      `INSERT INTO collection_promises (tenant_id, case_id, contact_id, amount, due_date, status, resolved_at)
       VALUES ($1,$2,$3,'500.00','2026-11-25',$4,$5)`,
      [TENANT_ID, caseId, contactId, status, status === 'open' ? null : '2026-11-26T08:00:00Z'],
    );
  };
  /** A case with one promise of the given status (needs a contact, which is a no_answer one). */
  const caseWithPromise = async (status: 'open' | 'kept' | 'broken', c: MkCase = {}) => {
    const id = await mkCase(c);
    await mkPromise(id, await mkContact(id, 'no_answer'), status);
    return id;
  };
  const counts = async () => ({
    cases: await ds.query('SELECT id, status, bucket, overdue_amount, created_at FROM collection_cases ORDER BY id'),
    contacts: await ds.query('SELECT id FROM collection_contacts ORDER BY id'),
    promises: await ds.query('SELECT id, status FROM collection_promises ORDER BY id'),
  });
  const sumMoney = (xs: string[]) => (xs.reduce((a, x) => a + Math.round(Number(x) * 100), 0) / 100).toFixed(2);
  const NUMERIC = ['cases', 'cured', 'contacts', 'reached', 'promises', 'kept', 'broken', 'open'] as const;

  beforeAll(async () => {
    if (!URL_) return;
    ds = createDataSource(URL_);
    await ds.initialize();
    await testing.resetAndSeed(ds);
    app = await createTestApp(URL_);
    for (const u of ['paolo', 'rina', 'carlos', 'marco', 'ella', 'diane', 'demo', 'celia', 'leo', 'jun'] as const) tokens[u] = await signIn(app, u);
  });
  afterAll(async () => {
    await app?.close();
    if (ds?.isInitialized) await ds.destroy();
  });
  beforeEach(async () => {
    if (ds) await ds.query('TRUNCATE collection_case_history, collection_promises, collection_contacts, collection_cases RESTART IDENTITY CASCADE');
  });

  itDb('AC-RPT5-01 the contact rate is contacts that reached the borrower over all contacts (success)', async () => {
    const c = await mkCase();
    for (const o of ['reached', 'promise_to_pay', 'refused_to_pay', 'no_answer']) await mkContact(c, o);
    const t = (await read()).totals;
    expect(t.contacts).toBe(4);
    expect(t.reached).toBe(3);
    expect(t.contactRate).toBe('0.7500');
  });

  itDb('AC-RPT5-01 a wrong number does not count as reached (success)', async () => {
    const c = await mkCase();
    for (const o of ['wrong_number', 'reached']) await mkContact(c, o);
    const t = (await read()).totals;
    expect({ contacts: t.contacts, reached: t.reached, rate: t.contactRate }).toEqual({ contacts: 2, reached: 1, rate: '0.5000' });
  });

  itDb('AC-RPT5-02 the promise-kept rate is Kept over Kept plus Broken, an open promise is counted apart (success)', async () => {
    await caseWithPromise('kept');
    await caseWithPromise('broken');
    await caseWithPromise('open');
    const t = (await read()).totals;
    expect({ promises: t.promises, kept: t.kept, broken: t.broken, open: t.open }).toEqual({ promises: 3, kept: 1, broken: 1, open: 1 });
    expect(t.promiseKeptRate).toBe('0.5000');
  });

  itDb('AC-RPT5-03 the cure rate is cured cases over cases (success)', async () => {
    await mkCase({ status: 'cured' });
    for (let i = 0; i < 3; i++) await mkCase();
    const t = (await read()).totals;
    expect({ cases: t.cases, cured: t.cured, rate: t.cureRate }).toEqual({ cases: 4, cured: 1, rate: '0.2500' });
  });

  itDb('AC-RPT5-04 recovery is summed exactly as decimal strings (success)', async () => {
    await mkCase({ status: 'cured', overdue: '3250.00' });
    await mkCase({ status: 'cured', overdue: '8400.50' });
    await mkCase({ status: 'open', overdue: '21300.00' });
    const t = (await read()).totals;
    expect(t.recovered).toBe('11650.50');
    expect(t.overdue).toBe('32950.50');
    expect(t.recoveryRate).toBe('0.3536'); // 11650.50 / 32950.50 = 0.35357...
    for (const k of ['overdue', 'recovered'] as const) expect(typeof t[k]).toBe('string');
  });

  itDb('AC-RPT5-05 rows by bucket add up to the totals and an empty bucket is not listed (success)', async () => {
    const a = await mkCase({ bucket: '1-30', overdue: '1000.10' });
    await mkCase({ bucket: '1-30', overdue: '2000.20', status: 'cured' });
    const b = await mkCase({ bucket: '31-60', overdue: '3000.30' });
    await mkCase({ bucket: '90+', overdue: '4000.40', status: 'cured' });
    await mkContact(a, 'reached');
    await mkContact(a, 'no_answer');
    await mkPromise(b, await mkContact(b, 'promise_to_pay'), 'kept');
    const r = await read();
    expect(r.rows.map((x) => x.bucket).sort()).toEqual(['1-30', '31-60', '90+']);
    expect(r.rows.find((x) => x.bucket === '1-30')).toMatchObject({ cases: 2, cured: 1, overdue: '3000.30', recovered: '2000.20' });
    for (const k of NUMERIC) expect(r.rows.reduce((s, x) => s + x[k], 0)).toBe(r.totals[k]);
    for (const k of ['overdue', 'recovered'] as const) expect(sumMoney(r.rows.map((x) => x[k]))).toBe(r.totals[k]);
    expect(r.totals).toMatchObject({ cases: 4, cured: 2, contacts: 3, reached: 2, promises: 1, kept: 1, overdue: '10001.00', recovered: '6000.60' });
  });

  describe('AC-RPT5-06 the date range', () => {
    beforeEach(async () => {
      await mkCase({ createdAt: '2026-11-10T08:00:00Z' });
      await mkCase({ createdAt: '2026-11-20T08:00:00Z' });
    });

    itDb('AC-RPT5-06 from selects cases by creation day (success)', async () => {
      expect((await read('?from=2026-11-15')).totals.cases).toBe(1);
      expect((await read('?to=2026-11-15')).totals.cases).toBe(1);
      expect((await read('?from=2026-11-10&to=2026-11-20')).totals.cases).toBe(2);
      expect((await read()).totals.cases).toBe(2);
    });

    itDb('AC-RPT5-06 both ends are whole UTC days (success, boundary)', async () => {
      await mkCase({ createdAt: '2026-11-15T00:00:00Z' });
      await mkCase({ createdAt: '2026-11-15T23:59:59Z' });
      await mkCase({ createdAt: '2026-11-14T23:59:59Z' });
      expect((await read('?from=2026-11-15&to=2026-11-15')).totals.cases).toBe(2);
    });

    itDb('AC-RPT5-06 a bad range is 400 with a readable problem and changes nothing (invalid)', async () => {
      const before = await counts();
      for (const q of ['?from=2026-11-20&to=2026-11-10', '?from=yesterday', '?to=tomorrow', '?from=2026-02-30', '?from=2026-13-01', '?from=15-11-2026']) {
        const res = await get(q, tokens.ella);
        expect({ q, status: res.status }).toEqual({ q, status: 400 });
        expect(res.headers['content-type']).toMatch(PROBLEM);
        expect(res.body).not.toHaveProperty('totals');
        expect(typeof (res.body.detail ?? res.body.title)).toBe('string');
      }
      expect(await counts()).toEqual(before);
    });
  });

  itDb('AC-RPT5-07 no case gives 200 with zero counts, "0.00" money and null rates (success)', async () => {
    const r = await read();
    expect(r.rows).toEqual([]);
    expect(r.totals).toEqual({ ...ZERO_COUNTS, overdue: '0.00', recovered: '0.00', contactRate: null, promiseKeptRate: null, cureRate: null, recoveryRate: null });
    const outside = await read('?from=2030-01-01');
    expect(outside.totals.cases).toBe(0);
    for (const k of RATES) expect(outside.totals[k]).toBeNull();
  });

  itDb('AC-RPT5-07 a rate with no denominator is null while the others show (success)', async () => {
    await mkCase({ status: 'cured', overdue: '100.00' });
    await mkCase({ overdue: '300.00' });
    const t: CollectionsPerformanceFigures = (await read()).totals;
    expect(t.contactRate).toBeNull();
    expect(t.promiseKeptRate).toBeNull();
    expect(t.cureRate).toBe('0.5000');
    expect(t.recoveryRate).toBe('0.2500');
  });

  itDb('AC-RPT5-07 only open promises leave the promise-kept rate null (success)', async () => {
    await caseWithPromise('open');
    const t = (await read()).totals;
    expect({ promises: t.promises, open: t.open, rate: t.promiseKeptRate }).toEqual({ promises: 1, open: 1, rate: null });
    expect(t.contactRate).toBe('0.0000'); // one contact (no_answer), none reached: a real zero, not null
  });

  itDb('AC-RPT5-08 lowVolume is true at 9 cases and false at 10, nothing padded (boundary)', async () => {
    expect(COLLECTIONS_REPORT_MIN_CASES).toBe(10);
    for (let i = 0; i < 9; i++) await mkCase();
    const nine = await read();
    expect(nine.lowVolume).toBe(true);
    expect(nine.totals.cases).toBe(9);
    await mkCase();
    const ten = await read();
    expect(ten.lowVolume).toBe(false);
    expect(ten.totals.cases).toBe(10);
  });

  itDb('AC-RPT5-08 lowVolume follows the cases in the range (success)', async () => {
    for (let i = 0; i < 10; i++) await mkCase({ createdAt: '2026-11-20T08:00:00Z' });
    await mkCase({ createdAt: '2026-11-10T08:00:00Z' });
    expect((await read('?from=2026-11-15')).lowVolume).toBe(false);
    expect((await read('?to=2026-11-12')).lowVolume).toBe(true);
  });

  itDb('AC-RPT5-09 the body says simulated and has no account number, borrower name, note, collector name or case id (success)', async () => {
    const id = await mkCase({ account: 'ACCT-9988776655', name: 'Teresa Villanueva Zzyzx', status: 'cured', overdue: '777.77' });
    const contact = await mkContact(id, 'promise_to_pay', { note: 'Borrower asked to call after the fiesta', collector: 'Quentin Qwertyson' });
    await mkPromise(id, contact, 'kept');
    const res = await get('', tokens.ella);
    expect(res.status).toBe(200);
    expect(res.body.simulated).toBe(true);
    const text = JSON.stringify(res.body);
    for (const secret of ['ACCT-9988776655', 'Teresa', 'Villanueva', 'Zzyzx', 'fiesta', 'Quentin', 'Qwertyson', id, contact]) expect(text).not.toContain(secret);
    for (const key of ['accountNumber', 'borrowerName', 'note', 'collectorName', 'caseId', 'items']) expect(text).not.toContain(`"${key}"`);
  });

  itDb('AC-RPT5-10 every other role gets 403 with no data (unauthorized)', async () => {
    await mkCase();
    for (const user of ['paolo', 'rina', 'carlos', 'marco', 'diane', 'demo', 'jun', 'celia', 'leo'] as const) {
      const res = await get('', tokens[user]);
      expect({ user, status: res.status }).toEqual({ user, status: 403 });
      expect(res.headers['content-type']).toMatch(PROBLEM);
      expect(res.body).not.toHaveProperty('totals');
    }
  });

  itDb('AC-RPT5-10 no token is 401, also with a bad range (unauthorized)', async () => {
    await mkCase();
    for (const q of ['', '?from=yesterday']) {
      const res = await get(q, null);
      expect(res.status).toBe(401);
      expect(res.body).not.toHaveProperty('totals');
    }
  });

  itDb('AC-RPT5-11 POST, PUT, PATCH and DELETE are refused and change nothing (unauthorized)', async () => {
    await caseWithPromise('open');
    const before = await counts();
    for (const m of ['post', 'put', 'patch', 'delete'] as const) {
      const res = await call(m, PATH, tokens.ella).send({});
      expect({ m, refused: res.status >= 400 && res.status < 500 }).toEqual({ m, refused: true });
      expect(res.body).not.toHaveProperty('totals');
    }
    expect(await counts()).toEqual(before);
  });
});
