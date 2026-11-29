/**
 * S8a acceptance: the simulated daily feed, buckets, queue, case view, daily trigger, configuration versions, case history
 * and the feed failure switch. Covers AC-S8A-01 to 08, 13, 23 to 25 and 27. Everything here is SIMULATED data.
 */
import { CollectionsService } from '@whitebank/base';
import { PROBLEM, S8aCtx, boot8a, call, caseOf, count, detail, fieldsOf, itDb, loadFeed, logContact, manila, queue, resetCollections, setFeed, shutdown } from './s8a-support';
import { setSwitch } from '../../test-utils';

describe('S8a acceptance: feed, buckets, queue and history', () => {
  let ctx: S8aCtx;
  beforeAll(async () => {
    if (process.env.DATABASE_URL) ctx = await boot8a();
  });
  beforeEach(async () => {
    if (ctx) await resetCollections(ctx);
  });
  afterAll(() => shutdown(ctx as never));

  itDb('AC-S8A-01 the load creates a case per delinquent loan, Teresa Villanueva (34 days) is in 31-60', async () => {
    const res = await loadFeed(ctx);
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ opened: 4, refreshed: 0, cured: 0, simulated: true });
    const items = (await queue(ctx)).items;
    expect(items).toHaveLength(4);
    const teresa = items.find((c: { borrowerName: string }) => c.borrowerName === 'Teresa Villanueva');
    expect(teresa).toMatchObject({ accountNumber: 'SIM-D-0002', daysPastDue: 34, bucket: '31-60', overdueAmount: '8400.50', outstandingBalance: '48000.00' });
  });

  itDb('AC-S8A-02 the bucket edges are right through the load', async () => {
    const days = [1, 30, 31, 60, 61, 90, 91];
    await setFeed(ctx, days.map((d, i) => [`SIM-T-${i}`, `Edge ${d}`, d, '100.00', '1000.00']));
    await loadFeed(ctx);
    const items = (await queue(ctx)).items as { daysPastDue: number; bucket: string }[];
    expect(Object.fromEntries(items.map((c) => [c.daysPastDue, c.bucket]))).toEqual({
      1: '1-30', 30: '1-30', 31: '31-60', 60: '31-60', 61: '61-90', 90: '61-90', 91: '90+',
    });
  });

  itDb('AC-S8A-03 the overview sums exactly where a float sum would not', async () => {
    await setFeed(ctx, [
      ['SIM-T-1', 'A', 5, '0.10', '100.00'],
      ['SIM-T-2', 'B', 6, '0.20', '100.00'],
      ['SIM-T-3', 'C', 40, '1234567.89', '2000000.00'],
    ]);
    await loadFeed(ctx);
    const res = await call(ctx, 'get', '/collections/overview', ctx.tokens.jun);
    expect(res.status).toBe(200);
    expect(res.body.buckets).toEqual([
      { bucket: '1-30', cases: 2, overdueTotal: '0.30' },
      { bucket: '31-60', cases: 1, overdueTotal: '1234567.89' },
      { bucket: '61-90', cases: 0, overdueTotal: '0.00' },
      { bucket: '90+', cases: 0, overdueTotal: '0.00' },
    ]);
  });

  itDb('AC-S8A-04 loading twice creates no duplicate, refreshes the figures and keeps the contact log', async () => {
    await loadFeed(ctx);
    const teresa = await caseOf(ctx, 'Teresa Villanueva');
    expect((await logContact(ctx, teresa.id, { channel: 'call', outcome: 'reached', note: 'spoke' })).status).toBe(201);
    await ctx.ds.query(`UPDATE sim_delinquent_loans SET days_past_due = 40 WHERE account_number = 'SIM-D-0002'`);
    const again = await loadFeed(ctx);
    expect(again.body).toMatchObject({ opened: 0, refreshed: 4, cured: 0 });
    expect(await count(ctx, 'collection_cases')).toBe(4);
    const d = await detail(ctx, teresa.id);
    expect(d.daysPastDue).toBe(40);
    expect(d.contacts).toHaveLength(1);
  });

  itDb('AC-S8A-05 a loan that left the feed is Cured and leaves the queue and the overview, its log stays readable', async () => {
    await loadFeed(ctx);
    const gabriel = await caseOf(ctx, 'Gabriel Cruz');
    await logContact(ctx, gabriel.id, { channel: 'sms', outcome: 'no_answer' });
    await ctx.ds.query(`DELETE FROM sim_delinquent_loans WHERE account_number = 'SIM-D-0001'`);
    const res = await loadFeed(ctx);
    expect(res.body).toMatchObject({ cured: 1 });
    expect((await queue(ctx)).items.map((c: { borrowerName: string }) => c.borrowerName)).not.toContain('Gabriel Cruz');
    const overview = (await call(ctx, 'get', '/collections/overview', ctx.tokens.jun)).body;
    expect(overview.buckets[0]).toMatchObject({ bucket: '1-30', cases: 0 });
    const d = await call(ctx, 'get', `/collections/cases/${gabriel.id}`, ctx.tokens.jun);
    expect(d.status).toBe(200);
    expect(d.body).toMatchObject({ status: 'cured' });
    expect(d.body.contacts).toHaveLength(1);
    expect(d.body.history.map((h: { kind: string }) => h.kind)).toEqual(['opened', 'contact', 'cured']);
  });

  itDb('AC-S8A-06 every response is labelled simulated', async () => {
    const load = await loadFeed(ctx);
    expect(load.body.simulated).toBe(true);
    expect((await call(ctx, 'get', '/collections/overview', ctx.tokens.jun)).body.simulated).toBe(true);
    const q = await queue(ctx);
    expect(q.simulated).toBe(true);
    expect(q.items.every((c: { simulated: boolean }) => c.simulated === true)).toBe(true);
    const d = await detail(ctx, q.items[0].id);
    expect(d.simulated).toBe(true);
    expect(d.history.every((h: { simulated: boolean }) => h.simulated === true)).toBe(true);
  });

  itDb('AC-S8A-07 the queue is most overdue first and filters by bucket; an unknown bucket is a field error', async () => {
    await loadFeed(ctx);
    const all = (await queue(ctx)).items as { daysPastDue: number }[];
    expect(all.map((c) => c.daysPastDue)).toEqual([120, 75, 34, 12]);
    const only = (await queue(ctx, '31-60')).items as { borrowerName: string }[];
    expect(only.map((c) => c.borrowerName)).toEqual(['Teresa Villanueva']);
    const bad = await call(ctx, 'get', '/collections/queue?bucket=1-3', ctx.tokens.jun);
    expect(bad.status).toBe(422);
    expect(bad.headers['content-type']).toMatch(PROBLEM);
    expect(fieldsOf(bad.body)).toEqual(['bucket']);
  });

  itDb('AC-S8A-08 the case view shows figures, contacts, promise and history; an unknown id is 404', async () => {
    await loadFeed(ctx);
    const teresa = await caseOf(ctx, 'Teresa Villanueva');
    await logContact(ctx, teresa.id, { channel: 'call', outcome: 'promise_to_pay', promiseAmount: '5000.00', promiseDate: '2026-12-03' });
    const d = await detail(ctx, teresa.id);
    expect(d).toMatchObject({ borrowerName: 'Teresa Villanueva', outstandingBalance: '48000.00', status: 'open', source: 'seed', configVersion: 'v1' });
    expect(d.contacts).toHaveLength(1);
    expect(d.contactWindow).toEqual({ start: '08:00', end: '19:00', timeZone: 'Asia/Manila' });
    expect(d.promises).toMatchObject([{ amount: '5000.00', dueDate: '2026-12-03', status: 'open' }]);
    for (const id of ['00000000-0000-4000-8000-000000000000', 'not-a-uuid']) {
      const res = await call(ctx, 'get', `/collections/cases/${id}`, ctx.tokens.jun);
      expect(res.status).toBe(404);
      expect(res.headers['content-type']).toMatch(PROBLEM);
    }
  });

  itDb('AC-S8A-13 a promise is Broken after its date on a still-delinquent loan and Kept when the loan has left the feed', async () => {
    await loadFeed(ctx);
    const teresa = await caseOf(ctx, 'Teresa Villanueva');
    const gabriel = await caseOf(ctx, 'Gabriel Cruz');
    await logContact(ctx, teresa.id, { channel: 'call', outcome: 'promise_to_pay', promiseAmount: '5000.00', promiseDate: '2026-12-02' });
    await logContact(ctx, gabriel.id, { channel: 'call', outcome: 'promise_to_pay', promiseAmount: '3250.00', promiseDate: '2026-12-02' });
    // On the promised date nothing is broken yet.
    ctx.clock.set(manila('2026-12-02T09:00:00'));
    await loadFeed(ctx);
    expect((await detail(ctx, teresa.id)).promises[0].status).toBe('open');
    // Gabriel paid and left the feed; Teresa is still delinquent after the date.
    await ctx.ds.query(`DELETE FROM sim_delinquent_loans WHERE account_number = 'SIM-D-0001'`);
    ctx.clock.set(manila('2026-12-03T09:00:00'));
    const res = await loadFeed(ctx);
    expect(res.body).toMatchObject({ promisesBroken: 1, promisesKept: 1 });
    expect((await detail(ctx, teresa.id)).promises[0]).toMatchObject({ status: 'broken' });
    expect((await detail(ctx, gabriel.id)).promises[0]).toMatchObject({ status: 'kept' });
  });

  itDb('AC-S8A-23 the daily trigger loads once per Manila day and writes system history', async () => {
    const service = ctx.app.get(CollectionsService);
    expect(await service.tick(new Date(manila('2026-11-30T06:00:00')))).toEqual({ loaded: true });
    expect(await service.tick(new Date(manila('2026-11-30T20:00:00')))).toEqual({ loaded: false });
    expect(await count(ctx, 'collection_cases')).toBe(4);
    expect(await service.tick(new Date(manila('2026-12-01T06:00:00')))).toEqual({ loaded: true });
    const d = await detail(ctx, (await caseOf(ctx, 'Teresa Villanueva')).id);
    expect(d.history).toMatchObject([{ kind: 'opened', actorType: 'system', actorName: 'System' }]);
  });

  itDb('AC-S8A-24 stored records keep their configuration version; a later version applies to new loads and contacts', async () => {
    await loadFeed(ctx);
    const teresa = await caseOf(ctx, 'Teresa Villanueva');
    expect((await logContact(ctx, teresa.id, { channel: 'call', outcome: 'reached' })).status).toBe(201);
    const v2 = { version: 'v2', bucketBounds: [15, 45, 75], contactRules: { startHour: 6, endHour: 22, maxPerDay: 1, maxPerWindow: 3, windowDays: 7 }, promise: { maxDaysAhead: 30 } };
    await ctx.ds.query(`INSERT INTO collections_config (tenant_id, version, config, created_at) VALUES ('bank-1','v2',$1, now() + interval '1 hour')`, [JSON.stringify(v2)]);
    // Before the load the stored case and contact still say v1.
    let d = await detail(ctx, teresa.id);
    expect(d).toMatchObject({ configVersion: 'v1', bucket: '31-60' });
    expect(d.contacts[0].configVersion).toBe('v1');
    await loadFeed(ctx);
    d = await detail(ctx, teresa.id);
    expect(d).toMatchObject({ configVersion: 'v2', bucket: '16-45' });
    expect(d.contacts[0].configVersion).toBe('v1');
    // 06:30 is outside the v1 hours but inside v2's.
    ctx.clock.set(manila('2026-12-01T06:30:00'));
    const res = await logContact(ctx, teresa.id, { channel: 'call', outcome: 'no_answer' });
    expect(res.status).toBe(201);
    expect(res.body.contacts[1].configVersion).toBe('v2');
  });

  itDb('AC-S8A-25 the case history shows the whole path in order, with the system acting for the daily trigger, and cannot be changed', async () => {
    const service = ctx.app.get(CollectionsService);
    await service.tick(new Date(manila('2026-11-30T06:00:00')));
    const teresa = await caseOf(ctx, 'Teresa Villanueva');
    await logContact(ctx, teresa.id, { channel: 'call', outcome: 'promise_to_pay', note: 'will pay Wednesday', promiseAmount: '5000.00', promiseDate: '2026-12-02' });
    await service.tick(new Date(manila('2026-12-03T06:00:00')));
    const d = await detail(ctx, teresa.id);
    expect(d.history.map((h: { kind: string; actorType: string; actorName: string; simulated: boolean }) => [h.kind, h.actorType, h.actorName, h.simulated])).toEqual([
      ['opened', 'system', 'System', true],
      ['contact', 'user', 'Jun Ramos', true],
      ['promise_recorded', 'user', 'Jun Ramos', true],
      ['promise_broken', 'system', 'System', true],
    ]);
    // The note is stored once, in the contact, not repeated in the history.
    expect(JSON.stringify(d.history)).not.toContain('will pay Wednesday');
    // A load that a collector triggers is recorded under the collector.
    await ctx.ds.query(`DELETE FROM sim_delinquent_loans WHERE account_number = 'SIM-D-0001'`);
    await loadFeed(ctx);
    const gabriel = await detail(ctx, (await ctx.ds.query(`SELECT id FROM collection_cases WHERE account_number = 'SIM-D-0001'`))[0].id);
    expect(gabriel.history.map((h: { kind: string; actorName: string }) => [h.kind, h.actorName])).toEqual([['opened', 'System'], ['cured', 'Jun Ramos']]);
    await expect(ctx.ds.query(`UPDATE collection_case_history SET kind = 'x'`)).rejects.toThrow(/append-only/);
    await expect(ctx.ds.query(`DELETE FROM collection_case_history`)).rejects.toThrow(/append-only/);
  });

  itDb('AC-S8A-01 a concurrent double load ends with one case per loan', async () => {
    const [a, b] = await Promise.all([loadFeed(ctx), loadFeed(ctx)]);
    expect([a.status, b.status]).toEqual([201, 201]);
    expect(await count(ctx, 'collection_cases')).toBe(4);
    expect(await count(ctx, 'collection_case_history')).toBe(4);
  });

  itDb('AC-S8A-27 a feed outage answers 503 and changes nothing; the next load after the switch clears works', async () => {
    await loadFeed(ctx);
    const teresa = await caseOf(ctx, 'Teresa Villanueva');
    await logContact(ctx, teresa.id, { channel: 'call', outcome: 'promise_to_pay', promiseAmount: '5000.00', promiseDate: '2026-12-02' });
    await ctx.ds.query(`DELETE FROM sim_delinquent_loans WHERE account_number = 'SIM-D-0001'`);
    ctx.clock.set(manila('2026-12-03T10:00:00'));
    const before = [await count(ctx, 'collection_cases'), await count(ctx, 'collection_case_history'), JSON.stringify(await detail(ctx, teresa.id))];
    expect((await setSwitch(ctx.app, 'delinquency_feed', 'outage')).status).toBe(200);
    const res = await loadFeed(ctx);
    expect(res.status).toBe(503);
    expect(res.headers['content-type']).toMatch(PROBLEM);
    expect(res.body).toMatchObject({ code: 'FEED_UNAVAILABLE' });
    expect(res.body.detail).toMatch(/Nothing was changed/);
    expect([await count(ctx, 'collection_cases'), await count(ctx, 'collection_case_history'), JSON.stringify(await detail(ctx, teresa.id))]).toEqual(before);
    await setSwitch(ctx.app, 'delinquency_feed', 'off');
    const ok = await loadFeed(ctx);
    expect(ok.status).toBe(201);
    expect(ok.body).toMatchObject({ cured: 1, promisesBroken: 1 });
  });

  itDb('AC-S8A-27 an empty feed while cases are open is refused with FEED_UNAVAILABLE and cures nothing', async () => {
    await loadFeed(ctx);
    const teresa = await caseOf(ctx, 'Teresa Villanueva');
    await logContact(ctx, teresa.id, { channel: 'call', outcome: 'promise_to_pay', promiseAmount: '5000.00', promiseDate: '2026-12-02' });
    await ctx.ds.query(`DELETE FROM sim_delinquent_loans`);
    const res = await loadFeed(ctx);
    expect(res.status).toBe(503);
    expect(res.body).toMatchObject({ code: 'FEED_UNAVAILABLE' });
    expect((await queue(ctx)).items).toHaveLength(4);
    expect((await detail(ctx, teresa.id)).promises[0].status).toBe('open');
    // With no open case an empty feed is simply an empty day.
    await ctx.ds.query(`UPDATE collection_cases SET status = 'cured'`);
    expect((await loadFeed(ctx)).status).toBe(201);
  });

  itDb('AC-S8A-27 a malformed feed reply is treated as unavailable', async () => {
    expect((await setSwitch(ctx.app, 'delinquency_feed', 'malformed')).status).toBe(200);
    const res = await loadFeed(ctx);
    expect(res.status).toBe(503);
    expect(await count(ctx, 'collection_cases')).toBe(0);
  });

  itDb('AC-S8A-27 only the demo operator sets the feed switch; an unknown mode is a field error and leaves it unchanged', async () => {
    for (const user of ['jun', 'paolo', 'diane'] as const) {
      const res = await call(ctx, 'put', '/dev/simulators/delinquency_feed', ctx.tokens[user], { mode: 'outage' });
      expect(res.status).toBe(403);
    }
    const bad = await call(ctx, 'put', '/dev/simulators/delinquency_feed', ctx.tokens.demo, { mode: 'timeout' });
    expect(bad.status).toBe(422);
    expect(fieldsOf(bad.body)).toEqual(['mode']);
    expect((await call(ctx, 'get', '/dev/simulators', ctx.tokens.demo)).body.delinquency_feed.mode).toBe('off');
    expect((await loadFeed(ctx)).status).toBe(201);
  });
});
