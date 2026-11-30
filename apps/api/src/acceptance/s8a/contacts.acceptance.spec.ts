/**
 * S8a acceptance: contact log, promise to pay and contact rules. Covers AC-S8A-09 to 12, 14 to 17 and 26.
 * The clock is the server's and is pinned per test (Monday 30 Nov 2026, 10:00 in Manila unless a test says otherwise).
 */
import { PROBLEM, S8aCtx, boot8a, call, caseOf, count, detail, fieldsOf, itDb, loadFeed, logContact, manila, resetCollections, shutdown } from './s8a-support';

describe('S8a acceptance: contacts, promises and contact rules', () => {
  let ctx: S8aCtx;
  beforeAll(async () => {
    if (process.env.DATABASE_URL) ctx = await boot8a();
  });
  beforeEach(async () => {
    if (!ctx) return;
    await resetCollections(ctx);
    await loadFeed(ctx);
  });
  afterAll(() => shutdown(ctx as never));

  const stored = async () => [await count(ctx, 'collection_contacts'), await count(ctx, 'collection_promises')];

  itDb('AC-S8A-09 a contact is logged with the collector, the server time, the channel, the outcome, the note and the configuration version', async () => {
    const teresa = await caseOf(ctx, 'Teresa Villanueva');
    const res = await logContact(ctx, teresa.id, { channel: 'call', outcome: 'reached', note: 'Teresa picked up and asked for time.' });
    expect(res.status).toBe(201);
    expect(res.body.contacts).toEqual([
      expect.objectContaining({ channel: 'call', outcome: 'reached', note: 'Teresa picked up and asked for time.', collectorName: 'Jun Ramos', occurredAt: '2026-11-30T02:00:00.000Z', configVersion: 'v1' }),
    ]);
    expect(res.body.history.map((h: { kind: string }) => h.kind)).toEqual(['opened', 'contact']);
  });

  itDb('AC-S8A-09 the time is the server clock, whatever the client sends', async () => {
    const teresa = await caseOf(ctx, 'Teresa Villanueva');
    const res = await logContact(ctx, teresa.id, { channel: 'call', outcome: 'reached', occurredAt: '2020-01-01T03:00:00Z' });
    expect(res.status).toBe(201);
    expect(res.body.contacts[0].occurredAt).toBe('2026-11-30T02:00:00.000Z');
  });

  itDb('AC-S8A-09 invalid contacts are rejected with a field error and nothing is stored', async () => {
    const teresa = await caseOf(ctx, 'Teresa Villanueva');
    const cases: [Record<string, unknown>, string[]][] = [
      [{ channel: 'carrier_pigeon', outcome: 'reached' }, ['channel']],
      [{ channel: 'call', outcome: 'happy' }, ['outcome']],
      [{ channel: 'call' }, ['outcome']],
      [{ outcome: 'reached' }, ['channel']],
      [{}, ['channel', 'outcome']],
      [{ channel: 'call', outcome: 'reached', note: 'x'.repeat(1001) }, ['note']],
      [{ channel: 'call', outcome: 'reached', note: 42 }, ['note']],
      [{ channel: 'call', outcome: 'reached', promiseAmount: '100.00' }, ['promiseAmount']],
    ];
    for (const [body, fields] of cases) {
      const res = await logContact(ctx, teresa.id, body);
      expect(res.status).toBe(422);
      expect(res.headers['content-type']).toMatch(PROBLEM);
      expect(fieldsOf(res.body).sort()).toEqual([...fields].sort());
    }
    expect(await stored()).toEqual([0, 0]);
    expect((await logContact(ctx, teresa.id, { channel: 'call', outcome: 'reached', note: 'x'.repeat(1000) })).status).toBe(201);
  });

  itDb('AC-S8A-09 notes and borrower names stay out of the log lines', async () => {
    const lines: string[] = [];
    const spies = [
      jest.spyOn(process.stdout, 'write').mockImplementation((c) => (lines.push(String(c)), true)),
      jest.spyOn(process.stderr, 'write').mockImplementation((c) => (lines.push(String(c)), true)),
    ];
    try {
      const teresa = await caseOf(ctx, 'Teresa Villanueva');
      await logContact(ctx, teresa.id, { channel: 'call', outcome: 'reached', note: 'SECRET-NOTE-TEXT' });
      await logContact(ctx, teresa.id, { channel: 'call', outcome: 'reached', note: 'SECRET-NOTE-TEXT' }); // refused by the frequency rule
    } finally {
      spies.forEach((s) => s.mockRestore());
    }
    const all = lines.join('');
    expect(all).toContain('/collections/cases/:id/contacts');
    expect(all).not.toContain('SECRET-NOTE-TEXT');
    expect(all).not.toContain('Villanueva');
  });

  itDb('AC-S8A-10 there is no route to change a contact and the database refuses it', async () => {
    const teresa = await caseOf(ctx, 'Teresa Villanueva');
    const res = await logContact(ctx, teresa.id, { channel: 'call', outcome: 'reached' });
    const contactId = res.body.contacts[0].id;
    for (const method of ['put', 'patch', 'delete'] as const) {
      expect((await call(ctx, method, `/collections/cases/${teresa.id}/contacts/${contactId}`, ctx.tokens.jun, {})).status).toBe(404);
    }
    await expect(ctx.ds.query(`UPDATE collection_contacts SET note = 'changed'`)).rejects.toThrow(/append-only/);
    await expect(ctx.ds.query(`DELETE FROM collection_contacts`)).rejects.toThrow(/append-only/);
    expect(await stored()).toEqual([1, 0]);
  });

  itDb('AC-S8A-11 a promise is recorded Open and linked to its contact', async () => {
    const teresa = await caseOf(ctx, 'Teresa Villanueva');
    const res = await logContact(ctx, teresa.id, { channel: 'call', outcome: 'promise_to_pay', promiseAmount: '5000', promiseDate: '2026-12-03' });
    expect(res.status).toBe(201);
    expect(res.body.promises).toEqual([expect.objectContaining({ amount: '5000.00', dueDate: '2026-12-03', status: 'open', contactId: res.body.contacts[0].id })]);
    expect(res.body.history.map((h: { kind: string }) => h.kind)).toEqual(['opened', 'contact', 'promise_recorded']);
    const row = (await call(ctx, 'get', '/collections/queue?bucket=31-60', ctx.tokens.jun)).body.items[0];
    expect(row.openPromise).toEqual({ amount: '5000.00', dueDate: '2026-12-03' });
  });

  itDb('AC-S8A-11 the limits hold at their edges: the full balance and 30 days ahead are accepted', async () => {
    const teresa = await caseOf(ctx, 'Teresa Villanueva');
    const res = await logContact(ctx, teresa.id, { channel: 'call', outcome: 'promise_to_pay', promiseAmount: '48000.00', promiseDate: '2026-12-30' });
    expect(res.status).toBe(201);
    const gabriel = await caseOf(ctx, 'Gabriel Cruz');
    const today = await logContact(ctx, gabriel.id, { channel: 'call', outcome: 'promise_to_pay', promiseAmount: '0.01', promiseDate: '2026-11-30' });
    expect(today.status).toBe(201);
  });

  itDb('AC-S8A-11 invalid promises are rejected and neither the contact nor the promise is stored', async () => {
    const teresa = await caseOf(ctx, 'Teresa Villanueva');
    const base = { channel: 'call', outcome: 'promise_to_pay', promiseAmount: '5000.00', promiseDate: '2026-12-03' };
    const cases: [Record<string, unknown>, string][] = [
      [{ ...base, promiseAmount: undefined }, 'promiseAmount'],
      [{ ...base, promiseAmount: '0.00' }, 'promiseAmount'],
      [{ ...base, promiseAmount: '5000.123' }, 'promiseAmount'],
      [{ ...base, promiseAmount: 5000 }, 'promiseAmount'],
      [{ ...base, promiseAmount: '48000.01' }, 'promiseAmount'],
      [{ ...base, promiseDate: undefined }, 'promiseDate'],
      [{ ...base, promiseDate: '2026-02-30' }, 'promiseDate'],
      [{ ...base, promiseDate: '2026-11-29' }, 'promiseDate'],
      [{ ...base, promiseDate: '2026-12-31' }, 'promiseDate'],
    ];
    for (const [body, field] of cases) {
      const res = await logContact(ctx, teresa.id, body);
      expect(res.status).toBe(422);
      expect(fieldsOf(res.body)).toEqual([field]);
    }
    expect(await stored()).toEqual([0, 0]);
  });

  itDb('AC-S8A-12 a second open promise is refused with 409 and nothing is stored', async () => {
    const teresa = await caseOf(ctx, 'Teresa Villanueva');
    await logContact(ctx, teresa.id, { channel: 'call', outcome: 'promise_to_pay', promiseAmount: '5000.00', promiseDate: '2026-12-03' });
    ctx.clock.set(manila('2026-12-01T10:00:00'));
    const res = await logContact(ctx, teresa.id, { channel: 'call', outcome: 'promise_to_pay', promiseAmount: '2000.00', promiseDate: '2026-12-04' });
    expect(res.status).toBe(409);
    expect(res.headers['content-type']).toMatch(PROBLEM);
    expect(res.body).toMatchObject({ code: 'PROMISE_ALREADY_OPEN' });
    expect(await stored()).toEqual([1, 1]);
  });

  itDb('AC-S8A-14 a call at night is refused with 422 naming the hours, and nothing is stored', async () => {
    const teresa = await caseOf(ctx, 'Teresa Villanueva');
    ctx.clock.set(manila('2026-11-30T22:30:00'));
    const res = await logContact(ctx, teresa.id, { channel: 'call', outcome: 'reached' });
    expect(res.status).toBe(422);
    expect(res.headers['content-type']).toMatch(PROBLEM);
    expect(res.body).toMatchObject({ code: 'CONTACT_OUTSIDE_HOURS', detail: 'Contacts are allowed from 08:00 to 19:00 (Asia/Manila). It is 22:30 now.' });
    expect(await stored()).toEqual([0, 0]);
    expect((await detail(ctx, teresa.id)).history.map((h: { kind: string }) => h.kind)).toEqual(['opened']);
  });

  itDb('AC-S8A-15 the hour edges: 07:59 refused, 08:00 allowed, 18:59 allowed, 19:00 refused', async () => {
    const edges: [string, string, number][] = [
      ['Gabriel Cruz', '07:59', 422],
      ['Teresa Villanueva', '08:00', 201],
      ['Lorna Dizon', '18:59', 201],
      ['Benedict Ocampo', '19:00', 422],
    ];
    for (const [name, time, status] of edges) {
      const c = await caseOf(ctx, name);
      ctx.clock.set(manila(`2026-11-30T${time}:00`));
      expect((await logContact(ctx, c.id, { channel: 'call', outcome: 'no_answer' })).status).toBe(status);
    }
    expect(await stored()).toEqual([2, 0]);
  });

  itDb('AC-S8A-16 one contact per case per day and three in a rolling 7 days', async () => {
    const teresa = await caseOf(ctx, 'Teresa Villanueva');
    ctx.clock.set(manila('2026-11-30T09:00:00'));
    expect((await logContact(ctx, teresa.id, { channel: 'call', outcome: 'no_answer' })).status).toBe(201);
    ctx.clock.set(manila('2026-11-30T15:00:00'));
    const second = await logContact(ctx, teresa.id, { channel: 'sms', outcome: 'no_answer' });
    expect(second.status).toBe(422);
    expect(second.body).toMatchObject({ code: 'CONTACT_FREQUENCY_LIMIT', detail: 'This case already has 1 contact today; the limit is 1 per day.' });
    expect(await stored()).toEqual([1, 0]);

    // Three contacts in the last week (the first above is the 30th): two more earlier days, then a fourth is refused.
    for (const day of ['2026-11-26', '2026-11-28']) {
      ctx.clock.set(manila(`${day}T09:00:00`));
      expect((await logContact(ctx, teresa.id, { channel: 'call', outcome: 'no_answer' })).status).toBe(201);
    }
    ctx.clock.set(manila('2026-12-01T09:00:00'));
    const fourth = await logContact(ctx, teresa.id, { channel: 'call', outcome: 'no_answer' });
    expect(fourth.status).toBe(422);
    expect(fourth.body).toMatchObject({ code: 'CONTACT_FREQUENCY_LIMIT', detail: 'This case already has 3 contacts in the last 7 days; the limit is 3.' });
    expect(await stored()).toEqual([3, 0]);
    // The window rolls on: a week after the oldest contact there is room again.
    ctx.clock.set(manila('2026-12-03T09:00:00'));
    expect((await logContact(ctx, teresa.id, { channel: 'call', outcome: 'no_answer' })).status).toBe(201);
  });

  itDb('AC-S8A-17 the rules apply to every channel and the refusal is in plain staff language', async () => {
    const teresa = await caseOf(ctx, 'Teresa Villanueva');
    ctx.clock.set(manila('2026-11-30T22:30:00'));
    for (const channel of ['call', 'sms', 'email', 'field_visit']) {
      const res = await logContact(ctx, teresa.id, { channel, outcome: 'no_answer' });
      expect(res.status).toBe(422);
      expect(res.body.detail).toBe('Contacts are allowed from 08:00 to 19:00 (Asia/Manila). It is 22:30 now.');
    }
    expect(await stored()).toEqual([0, 0]);
  });

  itDb('AC-S8A-16 two simultaneous contacts on one case cannot both pass the frequency rule', async () => {
    const teresa = await caseOf(ctx, 'Teresa Villanueva');
    const results = await Promise.all([
      logContact(ctx, teresa.id, { channel: 'call', outcome: 'no_answer' }),
      logContact(ctx, teresa.id, { channel: 'sms', outcome: 'no_answer' }),
    ]);
    expect(results.map((r) => r.status).sort()).toEqual([201, 422]);
    expect(await stored()).toEqual([1, 0]);
  });

  itDb('AC-S8A-26 a Cured case takes no new contact or promise with 409, and stays readable with its history', async () => {
    const gabriel = await caseOf(ctx, 'Gabriel Cruz');
    await ctx.ds.query(`DELETE FROM sim_delinquent_loans WHERE account_number = 'SIM-D-0001'`);
    await loadFeed(ctx);
    for (const body of [
      { channel: 'call', outcome: 'reached' },
      { channel: 'call', outcome: 'promise_to_pay', promiseAmount: '100.00', promiseDate: '2026-12-02' },
    ]) {
      const res = await logContact(ctx, gabriel.id, body);
      expect(res.status).toBe(409);
      expect(res.body).toMatchObject({ code: 'CASE_CURED' });
    }
    expect(await stored()).toEqual([0, 0]);
    const d = await call(ctx, 'get', `/collections/cases/${gabriel.id}`, ctx.tokens.jun);
    expect(d.status).toBe(200);
    expect(d.body.history.map((h: { kind: string }) => h.kind)).toEqual(['opened', 'cured']);
  });

  itDb('a contact on an unknown case is 404', async () => {
    const res = await logContact(ctx, '00000000-0000-4000-8000-000000000000', { channel: 'call', outcome: 'reached' });
    expect(res.status).toBe(404);
  });
});
