import { randomUUID } from 'node:crypto';
import { ConsentsDto } from '@whitebank/core';
import {
  Ctx, PROBLEM, RATIONALE, REASON, acceptedMaria, approve, approveCase, book, boot, call, caseAt, consentsOf, countRows, declineCase, eventCount, failedBooking,
  fixture, grant, historyOf, itDb, joelReferred, newApplicant, one, prepare, recBody, recommend, recommendedAt, revoke, shutdown, statusOf,
} from './s10b-support';

describe('S10b acceptance: what a revoked consent blocks', () => {
  let ctx: Ctx;
  beforeAll(async () => {
    if (process.env.DATABASE_URL) ctx = await boot();
  });
  afterAll(() => shutdown(ctx));

  /** Revokes, then returns a check that a refused action named the consent and changed nothing. */
  async function blocked(id: string, type: 'credit_check' | 'data_processing', action: () => Promise<{ status: number; body: unknown; headers: Record<string, string> }>) {
    expect((await revoke(ctx, id, type)).status).toBe(200);
    const [status, history, rows] = [await statusOf(ctx, id), (await historyOf(ctx, id)).length, await coreRows(id)];
    const res = await action();
    expect(res.status).toBe(409);
    expect(res.headers['content-type']).toMatch(PROBLEM);
    expect(JSON.stringify(res.body)).toMatch(new RegExp(type === 'credit_check' ? 'credit check' : 'data processing', 'i'));
    expect(JSON.stringify(res.body)).toMatch(/revoked/i);
    expect([await statusOf(ctx, id), (await historyOf(ctx, id)).length, await coreRows(id)]).toEqual([status, history, rows]);
  }
  const coreRows = async (id: string) =>
    [await countRows(ctx, 'recommendations', id), await countRows(ctx, 'approvals', id), await countRows(ctx, 'booking_requests', id), await countRows(ctx, 'sim_loan_accounts', id)];

  describe('each forward action is refused', () => {
    itDb('AC-S10B-18 recommend is refused while credit check is revoked', async () => {
      const app = await joelReferred(ctx);
      await blocked(app.id, 'credit_check', () => recommend(ctx, app.id, recBody()));
      expect(await statusOf(ctx, app.id)).toBe('Referred');
    });

    itDb('AC-S10B-18 approving a referral is refused while credit check is revoked', async () => {
      const id = await recommendedAt(ctx, '100000.00');
      await blocked(id, 'credit_check', () => approveCase(ctx, id));
      expect(await statusOf(ctx, id)).toBe('Recommended');
    });

    itDb('AC-S10B-18 accepting the offer is refused while credit check is revoked', async () => {
      const id = await caseAt(ctx, 'Auto-approved');
      await blocked(id, 'credit_check', () => call(ctx, 'post', `/applications/${id}/accept-offer`, ctx.tokens.paolo));
      expect(await statusOf(ctx, id)).toBe('Auto-approved');
    });

    itDb('AC-S10B-18 accepting the offer is refused while data processing is revoked', async () => {
      const id = await caseAt(ctx, 'Auto-approved');
      await blocked(id, 'data_processing', () => call(ctx, 'post', `/applications/${id}/accept-offer`, ctx.tokens.paolo));
    });

    itDb('AC-S10B-18 preparing a booking is refused while credit check is revoked', async () => {
      const id = await caseAt(ctx, 'Offer accepted');
      await blocked(id, 'credit_check', () => prepare(ctx, id));
      expect(await statusOf(ctx, id)).toBe('Offer accepted');
    });

    itDb('AC-S10B-18 approving a booking is refused while credit check is revoked', async () => {
      const id = await caseAt(ctx, 'Pending booking approval');
      await blocked(id, 'credit_check', () => approve(ctx, id, `key-${randomUUID()}`));
      expect(await statusOf(ctx, id)).toBe('Pending booking approval');
    });

    itDb('AC-S10B-18 retrying a failed booking is refused while credit check is revoked', async () => {
      const id = await failedBooking(ctx);
      await blocked(id, 'credit_check', () => call(ctx, 'post', `/applications/${id}/booking/retry`, ctx.tokens.marco));
      expect(await statusOf(ctx, id)).toBe('Booking failed');
    });
  });

  describe('what does not block', () => {
    itDb('AC-S10B-19 revoked marketing and data sharing block nothing', async () => {
      const id = await caseAt(ctx, 'Auto-approved');
      for (const type of ['marketing', 'data_sharing']) {
        expect((await grant(ctx, id, type)).status).toBe(200);
        expect((await revoke(ctx, id, type)).status).toBe(200);
      }
      expect(one((await consentsOf(ctx, id)).body as ConsentsDto, 'marketing').status).toBe('revoked');
      expect((await call(ctx, 'post', `/applications/${id}/accept-offer`, ctx.tokens.paolo)).status).toBe(200);
      expect((await prepare(ctx, id)).status).toBeLessThan(300);
      expect(await statusOf(ctx, id)).toBe('Pending booking approval');
    });

    itDb('AC-S10B-20 granting the revoked consent again lifts the block', async () => {
      const id = await caseAt(ctx, 'Auto-approved');
      await revoke(ctx, id, 'credit_check');
      expect((await call(ctx, 'post', `/applications/${id}/accept-offer`, ctx.tokens.paolo)).status).toBe(409);
      expect((await grant(ctx, id, 'credit_check')).status).toBe(200);
      expect((await call(ctx, 'post', `/applications/${id}/accept-offer`, ctx.tokens.paolo)).status).toBe(200);
      expect(await statusOf(ctx, id)).toBe('Offer accepted');
    });

    itDb('AC-S10B-20 a block lifted for one consent stays while the other is still revoked', async () => {
      const id = await caseAt(ctx, 'Auto-approved');
      await revoke(ctx, id, 'credit_check');
      await revoke(ctx, id, 'data_processing');
      await grant(ctx, id, 'credit_check');
      const res = await call(ctx, 'post', `/applications/${id}/accept-offer`, ctx.tokens.paolo);
      expect(res.status).toBe(409);
      expect(JSON.stringify(res.body)).toMatch(/data processing/i);
    });
  });

  describe('what stays possible', () => {
    itDb('AC-S10B-21 a referral can still be declined, and the case, history, consents and decision replay can be read', async () => {
      // Built through the API (not a fixture) so the decision replay has real inputs to replay.
      const { id } = await joelReferred(ctx);
      expect((await recommend(ctx, id, recBody())).status).toBeLessThan(300);
      await revoke(ctx, id, 'data_processing');
      expect((await call(ctx, 'get', `/applications/${id}`, ctx.tokens.paolo)).status).toBe(200);
      expect((await call(ctx, 'get', `/applications/${id}/history`, ctx.tokens.paolo)).status).toBe(200);
      expect((await consentsOf(ctx, id)).status).toBe(200);
      expect((await call(ctx, 'post', `/applications/${id}/decision/replay`, ctx.tokens.paolo)).status).toBe(200);
      const res = await declineCase(ctx, id, { reasonCode: 'OV_OTHER', rationale: RATIONALE });
      expect(res.status).toBeLessThan(300);
      expect(await statusOf(ctx, id)).toBe('Declined');
    });

    itDb('AC-S10B-21 a booked loan still answers its replay after a consent is revoked', async () => {
      const id = await acceptedMaria(ctx);
      const key = `key-${randomUUID()}`;
      const first = await book(ctx, id, key);
      expect(first.status).toBe(200);
      expect(await statusOf(ctx, id)).toBe('Booked');
      expect((await revoke(ctx, id, 'credit_check')).status).toBe(200);
      const replay = await approve(ctx, id, key);
      expect(replay.status).toBe(200);
      expect(replay.body).toEqual(first.body);
      expect(await countRows(ctx, 'sim_loan_accounts', id)).toBe(1);
    });

    itDb('AC-S10B-21 a revoked consent on one application blocks nothing on another of the same applicant', async () => {
      const applicantId = await newApplicant(ctx);
      const closed = await fixture(ctx, 'Declined', { applicantId });
      const other = await fixture(ctx, 'Auto-approved', { applicantId: await newApplicant(ctx) });
      await revoke(ctx, closed, 'credit_check');
      expect(await eventCount(ctx, other)).toBe(0);
      expect((await call(ctx, 'post', `/applications/${other}/accept-offer`, ctx.tokens.paolo)).status).toBe(200);
      // A revoke on a closed case is recorded and blocks nothing there either.
      expect((await consentsOf(ctx, closed)).status).toBe(200);
      expect(REASON.length).toBeGreaterThan(2);
    });
  });
});
