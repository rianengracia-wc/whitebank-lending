/**
 * S2b independent acceptance: withdrawal and cancellation.
 * Covers: AC-S2B-01 to AC-S2B-08 (08 is Should, included).
 */
import type { ApplicationDto } from '@whitebank/core';
import {
  S3Ctx, S3User, bookedCase, boot2b, call, cancel, caseDto, entries, expectReadable409, failedBooking, fieldsOf, fixture, historyCount, historyOf, itDb, lapsed,
  setOfferExpiry, shutdown, statusOf, terminalCase, withdraw, REASON, readCase, escalated,
} from './s2b-independent-support';

const WITHDRAWABLE = ['Auto-approved', 'Referred', 'Recommended', 'Approved', 'Escalated', 'Offer accepted', 'Pending booking approval'] as const;

describe('S2b independent acceptance: withdrawal and cancellation', () => {
  let ctx: S3Ctx;
  beforeAll(async () => {
    if (process.env.DATABASE_URL) ctx = await boot2b();
  });
  afterAll(() => shutdown(ctx));

  itDb('AC-S2B-01 a loan officer withdraws a Referred case with a reason and the case shows it', async () => {
    const id = await fixture(ctx, 'Referred');
    const res = await withdraw(ctx, id, { reason: 'Borrower found another lender' });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ id, status: 'Withdrawn' });
    const dto = await caseDto(ctx, id);
    expect(dto.status).toBe('Withdrawn');
    expect(dto.closure).toMatchObject({ kind: 'Withdrawn', reason: 'Borrower found another lender', byName: 'Paolo Tan' });
    expect(Number.isNaN(Date.parse((dto.closure as NonNullable<ApplicationDto['closure']>).at))).toBe(false);
    expect(await statusOf(ctx, id)).toBe('Withdrawn');
  });

  itDb('AC-S2B-02 a loan officer cancels an Approved case with a reason and the case shows it', async () => {
    const id = await fixture(ctx, 'Approved');
    const res = await cancel(ctx, id, { reason: 'Bank policy changed' });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ id, status: 'Cancelled' });
    const dto = await caseDto(ctx, id);
    expect(dto.status).toBe('Cancelled');
    expect(dto.closure).toMatchObject({ kind: 'Cancelled', reason: 'Bank policy changed', byName: 'Paolo Tan' });
  });

  itDb('AC-S2B-03 withdraw works from every withdrawable status', async () => {
    for (const status of WITHDRAWABLE) {
      const id = await fixture(ctx, status);
      const res = await withdraw(ctx, id);
      expect([status, res.status]).toEqual([status, 200]);
      expect(await statusOf(ctx, id)).toBe('Withdrawn');
    }
  });

  itDb('AC-S2B-03 cancel works from every withdrawable status', async () => {
    for (const status of WITHDRAWABLE) {
      const id = await fixture(ctx, status);
      const res = await cancel(ctx, id);
      expect([status, res.status]).toEqual([status, 200]);
      expect(await statusOf(ctx, id)).toBe('Cancelled');
    }
  });

  itDb('AC-S2B-04 from a status that cannot be closed both actions answer 409, change nothing and add no history', async () => {
    const lapsedId = await fixture(ctx, 'Auto-approved');
    await setOfferExpiry(ctx, lapsedId, lapsed());
    expect((await readCase(ctx, lapsedId)).status).toBe(200); // the read expires it
    const targets: [string, string][] = [
      ['Submitted', await fixture(ctx, 'Submitted')],
      ['Booking failed', await failedBooking(ctx)],
      ['Booked', await bookedCase(ctx)],
      ['Declined', await fixture(ctx, 'Declined')],
      ['Withdrawn', await terminalCase(ctx, 'Withdrawn')],
      ['Cancelled', await terminalCase(ctx, 'Cancelled')],
      ['Expired', lapsedId],
      ['Declined (escalated to Compliance)', await escalated(ctx)],
    ];
    for (const [status, id] of targets) {
      const before = { status: await statusOf(ctx, id), history: await historyCount(ctx, id) };
      for (const act of [withdraw, cancel]) {
        const res = await act(ctx, id);
        try {
          expectReadable409(res);
        } catch (e) {
          throw new Error(`${status}: expected a readable 409, got ${res.status} ${JSON.stringify(res.body)} (${(e as Error).message})`);
        }
      }
      expect({ status, now: await statusOf(ctx, id), history: await historyCount(ctx, id) }).toEqual({ status, now: before.status, history: before.history });
    }
  });

  itDb('AC-S2B-05 a missing, blank, whitespace-only or 501-character reason is 422 on the field "reason" and nothing changes', async () => {
    const bodies: [string, unknown][] = [
      ['no body field', {}],
      ['empty string', { reason: '' }],
      ['blank', { reason: '   \t ' }],
      ['501 characters', { reason: 'x'.repeat(501) }],
      ['not a string', { reason: 42 }],
    ];
    for (const act of [withdraw, cancel]) {
      const id = await fixture(ctx, 'Referred');
      const before = await historyCount(ctx, id);
      for (const [label, body] of bodies) {
        const res = await act(ctx, id, body);
        expect([label, res.status]).toEqual([label, 422]);
        expect(fieldsOf(res.body)).toContain('reason');
        expect(await statusOf(ctx, id)).toBe('Referred');
        expect(await historyCount(ctx, id)).toBe(before);
      }
      expect((await caseDto(ctx, id)).closure).toBeNull();
    }
  });

  itDb('AC-S2B-05 the boundary: 500 characters is accepted', async () => {
    const id = await fixture(ctx, 'Referred');
    const reason = 'r'.repeat(500);
    const res = await withdraw(ctx, id, { reason });
    expect(res.status).toBe(200);
    expect((await caseDto(ctx, id)).closure?.reason).toBe(reason);
  });

  itDb('AC-S2B-06 approver, loan ops, supervisor, Compliance and the demo operator get 403 on both actions and nothing changes', async () => {
    const id = await fixture(ctx, 'Recommended');
    const before = await historyCount(ctx, id);
    for (const user of ['rina', 'marco', 'ella', 'diane', 'demo'] as S3User[]) {
      for (const act of [withdraw, cancel]) {
        expect([user, (await act(ctx, id, { reason: REASON }, user)).status]).toEqual([user, 403]);
      }
    }
    expect(await statusOf(ctx, id)).toBe('Recommended');
    expect(await historyCount(ctx, id)).toBe(before);
  });

  itDb('AC-S2B-06 a request without a token is 401 and nothing changes', async () => {
    const id = await fixture(ctx, 'Recommended');
    const before = await historyCount(ctx, id);
    expect((await call(ctx, 'post', `/applications/${id}/withdraw`, undefined, { reason: REASON })).status).toBe(401);
    expect((await call(ctx, 'post', `/applications/${id}/cancel`, undefined, { reason: REASON })).status).toBe(401);
    expect(await statusOf(ctx, id)).toBe('Recommended');
    expect(await historyCount(ctx, id)).toBe(before);
  });

  itDb('AC-S2B-07 the history names the loan officer, the time, the action, the status change and the reason', async () => {
    const id = await fixture(ctx, 'Recommended');
    const before = Date.now();
    expect((await withdraw(ctx, id, { reason: 'Borrower changed plans' })).status).toBe(200);
    const h = await historyOf(ctx, id);
    const last = h[h.length - 1];
    expect(last).toMatchObject({
      applicationId: id, actorType: 'user', actorName: 'Paolo Tan', action: 'Withdrawn', fromStatus: 'Recommended', toStatus: 'Withdrawn', simulated: false,
    });
    expect(last.note).toMatchObject({ reason: 'Borrower changed plans' });
    expect(Date.parse(last.createdAt)).toBeGreaterThanOrEqual(before - 2000);
    expect(Date.parse(last.createdAt)).toBeLessThanOrEqual(Date.now() + 2000);
    expect(entries(h, 'Withdrawn')).toHaveLength(1);
  });

  itDb('AC-S2B-07 a cancellation is recorded with the action "Cancelled"', async () => {
    const id = await fixture(ctx, 'Offer accepted');
    expect((await cancel(ctx, id, { reason: 'Bank policy changed' })).status).toBe(200);
    const last = (await historyOf(ctx, id)).at(-1);
    expect(last).toMatchObject({ actorType: 'user', actorName: 'Paolo Tan', action: 'Cancelled', fromStatus: 'Offer accepted', toStatus: 'Cancelled', simulated: false });
    expect(last?.note).toMatchObject({ reason: 'Bank policy changed' });
  });

  itDb('AC-S2B-07 a closure whose history write fails leaves the status and the history untouched', async () => {
    const id = await fixture(ctx, 'Referred');
    const before = await historyCount(ctx, id);
    await ctx.ds.query(`CREATE OR REPLACE FUNCTION s2b_indep_fail() RETURNS trigger AS $$ BEGIN IF NEW.action = 'Withdrawn' THEN RAISE EXCEPTION 'forced history failure'; END IF; RETURN NEW; END $$ LANGUAGE plpgsql`);
    await ctx.ds.query(`CREATE TRIGGER s2b_indep_fail BEFORE INSERT ON case_history FOR EACH ROW EXECUTE FUNCTION s2b_indep_fail()`);
    try {
      const res = await withdraw(ctx, id);
      expect(res.status).toBeGreaterThanOrEqual(500);
    } finally {
      await ctx.ds.query(`DROP TRIGGER IF EXISTS s2b_indep_fail ON case_history`);
      await ctx.ds.query(`DROP FUNCTION IF EXISTS s2b_indep_fail()`);
    }
    expect(await statusOf(ctx, id)).toBe('Referred');
    expect(await historyCount(ctx, id)).toBe(before);
    expect((await caseDto(ctx, id)).closure).toBeNull();
  });

  itDb('AC-S2B-07 a refused closure (409 and 422) leaves no entry', async () => {
    const closed = await terminalCase(ctx, 'Withdrawn');
    const open = await fixture(ctx, 'Referred');
    const [a, b] = [await historyCount(ctx, closed), await historyCount(ctx, open)];
    expect((await withdraw(ctx, closed)).status).toBe(409);
    expect((await withdraw(ctx, open, { reason: ' ' })).status).toBe(422);
    expect(await historyCount(ctx, closed)).toBe(a);
    expect(await historyCount(ctx, open)).toBe(b);
  });

  itDb('AC-S2B-08 two parallel closures succeed once, the other is 409, a later one is 409, one closure entry', async () => {
    const id = await fixture(ctx, 'Recommended');
    const results = await Promise.all([withdraw(ctx, id), withdraw(ctx, id)]);
    expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
    expect((await withdraw(ctx, id)).status).toBe(409);
    const h = await historyOf(ctx, id);
    expect(entries(h, 'Withdrawn')).toHaveLength(1);
    expect(entries(h, 'Cancelled')).toHaveLength(0);
    expect(await statusOf(ctx, id)).toBe('Withdrawn');
  });

  itDb('AC-S2B-08 a parallel withdraw and cancel leave exactly one closure', async () => {
    const id = await fixture(ctx, 'Approved');
    const results = await Promise.all([withdraw(ctx, id), cancel(ctx, id), withdraw(ctx, id), cancel(ctx, id)]);
    expect(results.map((r) => r.status).sort()).toEqual([200, 409, 409, 409]);
    const h = await historyOf(ctx, id);
    expect(entries(h, 'Withdrawn').length + entries(h, 'Cancelled').length).toBe(1);
  });
});
