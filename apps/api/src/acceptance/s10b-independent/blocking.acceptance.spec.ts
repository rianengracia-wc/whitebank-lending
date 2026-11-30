import { randomUUID } from 'node:crypto';
import type { ApplicationDto } from '@whitebank/core';
import {
  S3Ctx, RATIONALE, acceptedFixture, acceptedMaria, approve, approveCase, book, boot3, call, consentOf, countRows, created, declineCase, failedBooking,
  fixture, grant, historyCount, itDb, joelReferred, newApplicant, ok, prepare, recBody, recommend, revoke, shutdown, statusOf, text, view,
} from './s10b-support';

describe('S10b independent acceptance: what a revoked consent blocks', () => {
  let ctx: S3Ctx;
  beforeAll(async () => { ctx = await boot3(); }, 60_000);
  afterAll(() => shutdown(ctx));

  const tables = ['booking_requests', 'sim_loan_accounts', 'sim_disbursements', 'approvals', 'recommendations'];
  const snapshot = async (id: string) => ({
    status: await statusOf(ctx, id),
    history: await historyCount(ctx, id),
    rows: await Promise.all(tables.map((t) => countRows(ctx, t, id))),
  });
  /** Revokes `type` as the loan officer, runs the action, and expects 409 naming the consent and no change. */
  async function expectBlocked(id: string, type: 'credit_check' | 'data_processing', act: () => Promise<{ status: number; body: unknown }>) {
    expect(ok((await revoke(ctx, id, type)).status)).toBe(true);
    const before = await snapshot(id);
    const res = await act();
    expect(res.status).toBe(409);
    expect(text(res.body)).toMatch(type === 'credit_check' ? /credit check/i : /data processing/i);
    expect(await snapshot(id)).toEqual(before);
  }

  itDb('AC-S10B-18 recommend is refused while credit check is revoked', async () => {
    const id = (await joelReferred(ctx)).id;
    await expectBlocked(id, 'credit_check', () => recommend(ctx, id, recBody()));
  });

  itDb('AC-S10B-18 approving a referral is refused while data processing is revoked', async () => {
    const id = await fixture(ctx, 'Recommended');
    await expectBlocked(id, 'data_processing', () => approveCase(ctx, id));
  });

  itDb('AC-S10B-18 accepting the offer is refused while credit check is revoked, and while data processing is revoked', async () => {
    const a = (await created(ctx, await newApplicant(ctx))).id;
    await expectBlocked(a, 'credit_check', () => call(ctx, 'post', `/applications/${a}/accept-offer`, ctx.tokens.paolo));
    const b = (await created(ctx, await newApplicant(ctx))).id;
    await expectBlocked(b, 'data_processing', () => call(ctx, 'post', `/applications/${b}/accept-offer`, ctx.tokens.paolo));
  });

  itDb('AC-S10B-18 preparing a booking is refused while a consent is revoked', async () => {
    const id = await acceptedFixture(ctx, '150000.00', 24);
    await expectBlocked(id, 'credit_check', () => prepare(ctx, id));
  });

  itDb('AC-S10B-18 approving a booking is refused while data processing is revoked', async () => {
    const id = await fixture(ctx, 'Pending booking approval');
    await expectBlocked(id, 'data_processing', () => approve(ctx, id, `k-${randomUUID()}`));
  });

  itDb('AC-S10B-18 retrying a failed booking is refused while credit check is revoked', async () => {
    const id = await failedBooking(ctx);
    await expectBlocked(id, 'credit_check', () => call(ctx, 'post', `/applications/${id}/booking/retry`, ctx.tokens.marco));
  });

  itDb('AC-S10B-19 a revoked marketing or data sharing consent blocks none of the actions', async () => {
    const a = (await created(ctx, await newApplicant(ctx))).id;
    for (const t of ['marketing', 'data_sharing']) {
      await grant(ctx, a, t);
      expect(ok((await revoke(ctx, a, t)).status)).toBe(true);
    }
    expect(ok((await call(ctx, 'post', `/applications/${a}/accept-offer`, ctx.tokens.paolo)).status)).toBe(true);
    expect(ok((await prepare(ctx, a)).status)).toBe(true);
    expect(ok((await approve(ctx, a, `k-${randomUUID()}`)).status)).toBe(true);
    expect(await statusOf(ctx, a)).toBe('Booked');
    // recommend and approve a referral with the optional consents revoked
    const j = (await joelReferred(ctx)).id;
    for (const t of ['marketing', 'data_sharing']) {
      await grant(ctx, j, t);
      await revoke(ctx, j, t);
    }
    expect(ok((await recommend(ctx, j, recBody())).status)).toBe(true);
    expect(ok((await approveCase(ctx, j)).status)).toBe(true);
  });

  itDb('AC-S10B-20 granting the revoked consent again lifts the block', async () => {
    const a = (await created(ctx, await newApplicant(ctx))).id;
    await revoke(ctx, a, 'credit_check');
    expect((await call(ctx, 'post', `/applications/${a}/accept-offer`, ctx.tokens.paolo)).status).toBe(409);
    expect(ok((await grant(ctx, a, 'credit_check')).status)).toBe(true);
    expect(ok((await call(ctx, 'post', `/applications/${a}/accept-offer`, ctx.tokens.paolo)).status)).toBe(true);
    expect(await statusOf(ctx, a)).toBe('Offer accepted');
    // data processing lifts the booking-preparation block the same way
    const id = await acceptedFixture(ctx, '150000.00', 24);
    await revoke(ctx, id, 'data_processing');
    expect((await prepare(ctx, id)).status).toBe(409);
    await grant(ctx, id, 'data_processing');
    expect(ok((await prepare(ctx, id)).status)).toBe(true);
  });

  itDb('AC-S10B-21 reads and a referral decline stay possible with a consent revoked', async () => {
    const id = await fixture(ctx, 'Recommended');
    await revoke(ctx, id, 'credit_check');
    const res = await declineCase(ctx, id, { reasonCode: 'OV_OTHER', rationale: RATIONALE });
    expect(ok(res.status)).toBe(true);
    expect(await statusOf(ctx, id)).toBe('Declined');
    expect((await call(ctx, 'get', `/applications/${id}`, ctx.tokens.paolo)).status).toBe(200);
    expect((await call(ctx, 'get', `/applications/${id}/history`, ctx.tokens.paolo)).status).toBe(200);
    expect((await view(ctx, id)).status).toBe(200);
    const open = await fixture(ctx, 'Recommended');
    await revoke(ctx, open, 'data_processing');
    for (const p of ['', '/history', '/decision', '/consents']) expect((await call(ctx, 'get', `/applications/${open}${p}`, ctx.tokens.paolo)).status).toBe(200);
  });

  itDb('AC-S10B-21 a booked loan still answers its replay with the stored loan', async () => {
    const id = await acceptedMaria(ctx);
    const first = await book(ctx, id, 'k-s10b-replay');
    expect(ok(first.status)).toBe(true);
    const hist = await historyCount(ctx, id);
    expect(ok((await revoke(ctx, id, 'credit_check')).status)).toBe(true);
    const histAfterRevoke = await historyCount(ctx, id);
    expect(histAfterRevoke).toBe(hist + 1);
    const again = await approve(ctx, id, 'k-s10b-replay');
    expect(ok(again.status)).toBe(true);
    expect(again.body).toEqual(first.body);
    expect(await countRows(ctx, 'sim_loan_accounts', id)).toBe(1);
    expect(await countRows(ctx, 'sim_disbursements', id)).toBe(1);
    expect(await historyCount(ctx, id)).toBe(histAfterRevoke);
    expect(await statusOf(ctx, id)).toBe('Booked');
  });

  itDb('AC-S10B-21 a consent revoked on one case blocks nothing on another case of the same applicant', async () => {
    const a: ApplicationDto = await created(ctx, await newApplicant(ctx));
    await revoke(ctx, a.id, 'credit_check');
    const other = await fixture(ctx, 'Auto-approved', { applicantId: a.applicantId, ruleSetId: undefined, amount: '100000.00', tenorMonths: 24 });
    expect(ok((await call(ctx, 'post', `/applications/${other}/accept-offer`, ctx.tokens.paolo)).status)).toBe(true);
    expect(ok((await prepare(ctx, other)).status)).toBe(true);
    expect(ok((await approve(ctx, other, `k-${randomUUID()}`)).status)).toBe(true);
    expect(await statusOf(ctx, other)).toBe('Booked');
    expect((await consentOf(ctx, other, 'credit_check')).status).toBe('active');
    expect((await consentOf(ctx, a.id, 'credit_check')).status).toBe('revoked');
  });
});
