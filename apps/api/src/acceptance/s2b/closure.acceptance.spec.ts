import type { ApplicationDto } from '@whitebank/core';
import { testing } from '@whitebank/base';
import { REASON, S2bCtx, boot2b, call, cancel, fixture, freshApplicant, historyOf, itDb, joelReferred, setStatus, statusNow, withdraw } from './s2b-support';

const WITHDRAWABLE = ['Auto-approved', 'Referred', 'Recommended', 'Approved', 'Escalated', 'Offer accepted', 'Pending booking approval'] as const;

describe('S2b withdrawal and cancellation (AC-S2B-01 to 08, 12)', () => {
  let ctx: S2bCtx;
  beforeAll(async () => {
    if (process.env.DATABASE_URL) ctx = await boot2b();
  });
  afterAll(async () => {
    await ctx?.app?.close();
    if (ctx?.ds?.isInitialized) await ctx.ds.destroy();
  });

  const historyCount = async (id: string) => (await historyOf(ctx, id)).length;

  itDb('AC-S2B-01 a loan officer withdraws an open case with a reason', async () => {
    const joel = await joelReferred(ctx);
    const res = await withdraw(ctx, joel.id);
    expect(res.status).toBe(200);
    const body = res.body as ApplicationDto;
    expect(body.status).toBe('Withdrawn');
    expect(body.closure).toMatchObject({ kind: 'Withdrawn', reason: REASON, byName: expect.any(String) });
  });

  itDb('AC-S2B-02 a loan officer cancels an open case with a reason', async () => {
    const id = await fixture(ctx, 'Approved');
    const res = await cancel(ctx, id, { reason: 'Bank policy changed' });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ status: 'Cancelled', closure: { kind: 'Cancelled', reason: 'Bank policy changed' } });
  });

  itDb('AC-S2B-03 every withdrawable status can be withdrawn and cancelled', async () => {
    for (const status of WITHDRAWABLE) {
      const a = await fixture(ctx, status);
      const b = await fixture(ctx, status);
      expect((await withdraw(ctx, a)).body).toMatchObject({ status: 'Withdrawn' });
      expect((await cancel(ctx, b)).body).toMatchObject({ status: 'Cancelled' });
    }
  });

  itDb('AC-S2B-04 a status that cannot be closed answers 409 and changes nothing', async () => {
    const booked = await fixture(ctx, 'Auto-approved');
    await setStatus(ctx, booked, 'Booked');
    const ids: Record<string, string> = {
      Submitted: await fixture(ctx, 'Submitted'),
      'Booking failed': await fixture(ctx, 'Booking failed'),
      Declined: await fixture(ctx, 'Declined'),
      Booked: booked,
      'Compliance review': await testing.createApplicationInStatus(ctx.ds, { status: 'Declined', escalated: true, applicantId: await freshApplicant(ctx) }),
    };
    for (const s of ['Withdrawn', 'Cancelled', 'Expired']) {
      const id = await fixture(ctx, 'Referred');
      await setStatus(ctx, id, s);
      ids[s] = id;
    }
    for (const [label, id] of Object.entries(ids)) {
      const before = { status: await statusNow(ctx, id), entries: await historyCount(id) };
      for (const act of [withdraw, cancel]) {
        const res = await act(ctx, id);
        expect({ label, status: res.status }).toEqual({ label, status: 409 });
        expect(res.body.detail ?? res.body.message).toEqual(expect.any(String));
      }
      expect({ status: await statusNow(ctx, id), entries: await historyCount(id) }).toEqual(before);
    }
  });

  itDb('AC-S2B-05 a missing, blank or too long reason is a 422 on "reason"', async () => {
    const id = await fixture(ctx, 'Referred');
    for (const body of [{}, { reason: '' }, { reason: '   ' }, { reason: 'x'.repeat(501) }, { reason: 7 }]) {
      for (const act of [withdraw, cancel]) {
        const res = await act(ctx, id, body);
        expect(res.status).toBe(422);
        expect((res.body.errors as { field: string }[]).map((e) => e.field)).toEqual(['reason']);
      }
    }
    expect(await statusNow(ctx, id)).toBe('Referred');
    expect((await withdraw(ctx, id, { reason: 'x'.repeat(500) })).status).toBe(200);
  });

  itDb('AC-S2B-06 only a loan officer can close a case', async () => {
    const id = await fixture(ctx, 'Referred');
    for (const user of ['rina', 'marco', 'ella', 'diane', 'demo'] as const) {
      expect((await withdraw(ctx, id, undefined, user)).status).toBe(403);
      expect((await cancel(ctx, id, undefined, user)).status).toBe(403);
    }
    expect((await call(ctx, 'post', `/applications/${id}/withdraw`, undefined, { reason: REASON })).status).toBe(401);
    expect((await call(ctx, 'post', `/applications/${id}/cancel`, undefined, { reason: REASON })).status).toBe(401);
    expect(await statusNow(ctx, id)).toBe('Referred');
  });

  itDb('AC-S2B-07 the history shows who, when and why', async () => {
    const id = await fixture(ctx, 'Recommended');
    const before = await historyCount(id);
    await withdraw(ctx, id, { reason: '  Borrower asked to stop  ' });
    const history = await historyOf(ctx, id);
    expect(history).toHaveLength(before + 1);
    expect(history[history.length - 1]).toMatchObject({
      actorType: 'user',
      actorName: 'Paolo Tan',
      simulated: false,
      action: 'Withdrawn',
      fromStatus: 'Recommended',
      toStatus: 'Withdrawn',
      note: { reason: 'Borrower asked to stop' },
    });
    expect(new Date(history[history.length - 1].createdAt).getTime()).toBeGreaterThan(0);
  });

  itDb('AC-S2B-07 a failed closure leaves no entry and no status change', async () => {
    const id = await fixture(ctx, 'Referred');
    await ctx.ds.query(`CREATE FUNCTION s2b_fail() RETURNS trigger AS $$ BEGIN RAISE EXCEPTION 'history write failed'; END $$ LANGUAGE plpgsql`);
    await ctx.ds.query(`CREATE TRIGGER s2b_fail BEFORE INSERT ON case_history FOR EACH ROW WHEN (NEW.to_status = 'Withdrawn') EXECUTE FUNCTION s2b_fail()`);
    try {
      const before = await historyCount(id);
      expect((await withdraw(ctx, id)).status).toBe(500);
      expect(await statusNow(ctx, id)).toBe('Referred');
      expect(await historyCount(id)).toBe(before);
    } finally {
      await ctx.ds.query(`DROP TRIGGER s2b_fail ON case_history`);
      await ctx.ds.query(`DROP FUNCTION s2b_fail()`);
    }
  });

  itDb('AC-S2B-07 the reason is never written to the log', async () => {
    const id = await fixture(ctx, 'Referred');
    const seen: string[] = [];
    const spies = (['log', 'info', 'warn', 'error'] as const).map((k) => jest.spyOn(console, k).mockImplementation((...a: unknown[]) => void seen.push(a.map(String).join(' '))));
    const out = jest.spyOn(process.stdout, 'write').mockImplementation(((c: unknown) => (seen.push(String(c)), true)) as never);
    try {
      expect((await withdraw(ctx, id, { reason: 'Secret reason zq81' })).status).toBe(200);
    } finally {
      for (const s of [...spies, out]) s.mockRestore();
    }
    expect(seen.join('|')).not.toContain('zq81');
  });

  itDb('AC-S2B-08 closing the same case twice, also at the same time, succeeds once', async () => {
    const id = await fixture(ctx, 'Approved');
    const results = await Promise.all([withdraw(ctx, id), withdraw(ctx, id), cancel(ctx, id)]);
    expect(results.map((r) => r.status).sort()).toEqual([200, 409, 409]);
    expect((await withdraw(ctx, id)).status).toBe(409);
    const closures = (await historyOf(ctx, id)).filter((h) => h.toStatus === 'Withdrawn' || h.toStatus === 'Cancelled');
    expect(closures).toHaveLength(1);
  });

  itDb('AC-S2B-12 a closed case stays readable with its decision, recommendation, history and reason', async () => {
    const id = await fixture(ctx, 'Recommended');
    await withdraw(ctx, id);
    const officer = (await call(ctx, 'get', `/applications/${id}`, ctx.tokens.paolo)).body as ApplicationDto;
    expect(officer).toMatchObject({ status: 'Withdrawn', closure: { reason: REASON } });
    expect(officer.recommendation).not.toBeNull();
    expect((await call(ctx, 'get', `/applications/${id}/decision`, ctx.tokens.paolo)).status).toBe(200);
    expect((await historyOf(ctx, id)).length).toBeGreaterThan(1);
    expect((await call(ctx, 'get', `/applications/${id}`, ctx.tokens.rina)).status).toBe(200);
  });

  itDb('AC-S2B-12 the Compliance rules of AC-S3-19 are unchanged', async () => {
    const id = await testing.createApplicationInStatus(ctx.ds, { status: 'Declined', escalated: true, applicantId: await freshApplicant(ctx) });
    expect((await call(ctx, 'get', `/applications/${id}`, ctx.tokens.diane)).status).toBe(200);
    expect((await withdraw(ctx, id, undefined, 'diane')).status).toBe(403);
    expect((await withdraw(ctx, id)).status).toBe(409);
  });
});
