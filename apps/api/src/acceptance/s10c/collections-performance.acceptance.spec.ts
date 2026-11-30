/**
 * S10c acceptance: the collections performance report (LND-RPT-005). Covers AC-RPT5-01 to 11.
 * Cases, contacts and promises are inserted directly into the S8a tables, so the figures are tested against known data.
 */
import { randomUUID } from 'node:crypto';
import { TENANT_ID } from '@whitebank/base';
import { OTHER_USERS, PROBLEM, S8aCtx, boot8a, call, caseOf, count, itDb, loadFeed, logContact, resetCollections, shutdown } from '../s8a/s8a-support';

const ROUTE = '/reports/collections-performance';
const ZERO = {
  cases: 0, cured: 0, contacts: 0, reached: 0, promises: 0, kept: 0, broken: 0, open: 0,
  overdue: '0.00', recovered: '0.00', contactRate: null, promiseKeptRate: null, cureRate: null, recoveryRate: null,
};

describe('S10c acceptance: collections performance report', () => {
  let ctx: S8aCtx;
  beforeAll(async () => {
    if (process.env.DATABASE_URL) ctx = await boot8a();
  });
  beforeEach(async () => {
    if (ctx) await resetCollections(ctx);
  });
  afterAll(() => shutdown(ctx as never));

  let n = 0;
  const q = (sql: string, p: unknown[]) => ctx.ds.query(sql, p);
  async function mkCase(bucket: string, overdue: string, status: 'open' | 'cured' = 'open', createdAt = '2026-11-20T03:00:00Z'): Promise<string> {
    const [row] = await q(
      `INSERT INTO collection_cases (tenant_id, account_number, borrower_name, days_past_due, bucket, overdue_amount, outstanding_balance, status, source, config_version, last_feed_date, created_at)
       VALUES ($1,$2,'Fixture Name',10,$3,$4,'50000.00',$5,'feed','v1','2026-11-20',$6) RETURNING id`,
      [TENANT_ID, `FX-${++n}`, bucket, overdue, status, createdAt],
    );
    return row.id;
  }
  async function mkContact(caseId: string, outcome: string): Promise<string> {
    const [row] = await q(
      `INSERT INTO collection_contacts (tenant_id, case_id, channel, outcome, collector_id, collector_name, occurred_at, config_version)
       VALUES ($1,$2,'call',$3,$4,'Fixture Collector','2026-11-20T03:00:00Z','v1') RETURNING id`,
      [TENANT_ID, caseId, outcome, randomUUID()],
    );
    return row.id;
  }
  const mkPromise = (caseId: string, contactId: string, status: 'open' | 'kept' | 'broken') =>
    q(`INSERT INTO collection_promises (tenant_id, case_id, contact_id, amount, due_date, status) VALUES ($1,$2,$3,'100.00','2026-12-01',$4)`, [TENANT_ID, caseId, contactId, status]);
  const report = async (qs = '') => (await call(ctx, 'get', `${ROUTE}${qs}`, ctx.tokens.ella)).body;

  itDb('AC-RPT5-01 the contact rate counts reached, promise to pay and refused to pay over all contacts', async () => {
    const c = await mkCase('1-30', '1000.00');
    for (const o of ['no_answer', 'reached', 'promise_to_pay', 'refused_to_pay']) await mkContact(c, o);
    const { totals } = await report();
    expect(totals).toMatchObject({ contacts: 4, reached: 3, contactRate: '0.7500' });
  });

  itDb('AC-RPT5-02 the promise-kept rate is kept over kept plus broken; open is counted apart', async () => {
    for (const s of ['kept', 'broken', 'open'] as const) {
      const c = await mkCase('1-30', '1000.00');
      await mkPromise(c, await mkContact(c, 'promise_to_pay'), s);
    }
    const { totals } = await report();
    expect(totals).toMatchObject({ promises: 3, kept: 1, broken: 1, open: 1, promiseKeptRate: '0.5000' });
  });

  itDb('AC-RPT5-03 the cure rate is cured cases over cases', async () => {
    await mkCase('1-30', '1000.00', 'cured');
    for (let i = 0; i < 3; i++) await mkCase('1-30', '1000.00');
    expect((await report()).totals).toMatchObject({ cases: 4, cured: 1, cureRate: '0.2500' });
  });

  itDb('AC-RPT5-04 recovery is summed as exact decimal strings', async () => {
    await mkCase('1-30', '3250.00', 'cured');
    await mkCase('31-60', '8400.50', 'cured');
    await mkCase('1-30', '12000.00');
    await mkCase('31-60', '9300.00');
    const { totals } = await report();
    expect(totals).toMatchObject({ overdue: '32950.50', recovered: '11650.50', recoveryRate: '0.3536' });
  });

  itDb('AC-RPT5-05 figures are per bucket in bucket order, a bucket with no case is not listed, totals equal the rows', async () => {
    await mkCase('90+', '500.10');
    await mkCase('31-60', '700.20', 'cured');
    await mkCase('1-30', '100.30');
    await mkCase('1-30', '200.40');
    const body = await report();
    expect(body.rows.map((r: { bucket: string }) => r.bucket)).toEqual(['1-30', '31-60', '90+']);
    expect(body.rows[0]).toMatchObject({ cases: 2, overdue: '300.70' });
    expect(body.totals).toMatchObject({ cases: 4, cured: 1, overdue: '1501.00', recovered: '700.20' });
  });

  itDb('AC-RPT5-06 the range selects cases by the day they were created; to is inclusive', async () => {
    await mkCase('1-30', '100.00', 'open', '2026-11-20T03:00:00Z');
    await mkCase('1-30', '100.00', 'open', '2026-11-10T03:00:00Z');
    await mkCase('1-30', '100.00', 'open', '2026-11-25T23:59:59Z');
    const body = await report('?from=2026-11-15');
    expect(body).toMatchObject({ from: '2026-11-15', to: null });
    expect(body.totals.cases).toBe(2);
    expect((await report('?from=2026-11-15&to=2026-11-25')).totals.cases).toBe(2);
    expect((await report('?to=2026-11-10')).totals.cases).toBe(1);
    expect((await report()).totals.cases).toBe(3);
  });

  itDb('AC-RPT5-06 an invalid range is rejected with a 400 problem and nothing changes', async () => {
    await mkCase('1-30', '100.00');
    const before = await count(ctx, 'collection_cases');
    for (const qs of ['from=2026-11-30&to=2026-11-01', 'from=yesterday', 'from=yesterday&to=2026-11-01', 'from=2026-02-30']) {
      const res = await call(ctx, 'get', `${ROUTE}?${qs}`, ctx.tokens.ella);
      expect([qs, res.status]).toEqual([qs, 400]);
      expect(res.headers['content-type']).toMatch(PROBLEM);
      expect(String(res.body.detail ?? '')).not.toBe('');
    }
    expect(await count(ctx, 'collection_cases')).toBe(before);
  });

  itDb('AC-RPT5-07 an empty range gives zeros, "0.00" money and null rates, not an error', async () => {
    await mkCase('1-30', '100.00');
    const res = await call(ctx, 'get', `${ROUTE}?from=2020-01-01&to=2020-01-31`, ctx.tokens.ella);
    expect(res.status).toBe(200);
    expect(res.body.rows).toEqual([]);
    expect(res.body.totals).toEqual(ZERO);
  });

  itDb('AC-RPT5-07 a rate with a zero denominator is null while the others are shown', async () => {
    await mkCase('1-30', '100.00', 'cured');
    await mkCase('1-30', '100.00');
    const { totals, rows } = await report();
    expect(totals).toMatchObject({ contacts: 0, promises: 0, contactRate: null, promiseKeptRate: null, cureRate: '0.5000', recoveryRate: '0.5000' });
    expect(rows[0]).toMatchObject({ contactRate: null, promiseKeptRate: null, cureRate: '0.5000' });
  });

  itDb('AC-RPT5-08 lowVolume is true at 9 cases and false at 10; figures are not padded', async () => {
    for (let i = 0; i < 9; i++) await mkCase('1-30', '100.00');
    const nine = await report();
    expect(nine.lowVolume).toBe(true);
    expect(nine.totals.cases).toBe(9);
    await mkCase('1-30', '100.00');
    const ten = await report();
    expect(ten.lowVolume).toBe(false);
    expect(ten.totals.cases).toBe(10);
  });

  itDb('AC-RPT5-09 the body is simulated and holds aggregates only (the seeded demo is low volume)', async () => {
    await loadFeed(ctx);
    const teresa = await caseOf(ctx, 'Teresa Villanueva');
    const note = 'PRIVATE-NOTE-TEXT';
    expect((await logContact(ctx, teresa.id, { channel: 'call', outcome: 'reached', note })).status).toBe(201);
    const accounts: { account_number: string; borrower_name: string; collector_name: string | null }[] = await q(
      `SELECT c.account_number, c.borrower_name, k.collector_name FROM collection_cases c LEFT JOIN collection_contacts k ON k.case_id = c.id`,
      [],
    );
    const body = await report();
    expect(body).toMatchObject({ simulated: true, lowVolume: true });
    expect(body.totals).toMatchObject({ cases: 4, contacts: 1, reached: 1, contactRate: '1.0000' });
    const text = JSON.stringify(body);
    const secrets = [teresa.id, note, ...accounts.flatMap((a) => [a.account_number, a.borrower_name, a.collector_name])].filter((s): s is string => !!s);
    for (const s of secrets) expect([s, text.includes(s)]).toEqual([s, false]);
    expect(text).not.toMatch(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/);
  });

  for (const user of OTHER_USERS.filter((u) => u !== 'ella')) {
    itDb(`AC-RPT5-10 ${user} gets 403`, async () => {
      expect((await call(ctx, 'get', ROUTE, ctx.tokens[user])).status).toBe(403);
    });
  }
  itDb('AC-RPT5-10 the supervisor reads (200) and no token gets 401', async () => {
    expect((await call(ctx, 'get', ROUTE, ctx.tokens.ella)).status).toBe(200);
    const none = await call(ctx, 'get', ROUTE);
    expect(none.status).toBe(401);
    expect(none.headers['content-type']).toMatch(PROBLEM);
  });

  itDb('AC-RPT5-11 POST, PUT, PATCH and DELETE are refused and no case, contact or promise changes', async () => {
    const c = await mkCase('1-30', '100.00');
    await mkPromise(c, await mkContact(c, 'promise_to_pay'), 'open');
    const snap = async () => Promise.all(['collection_cases', 'collection_contacts', 'collection_promises'].map((t) => count(ctx, t)));
    const before = await snap();
    const figures = await report();
    for (const method of ['post', 'put', 'patch', 'delete'] as const) {
      const res = await call(ctx, method, ROUTE, ctx.tokens.ella, {});
      expect([method, res.status >= 400 && res.status < 500]).toEqual([method, true]);
    }
    expect(await snap()).toEqual(before);
    expect(await report()).toEqual(figures);
  });
});
