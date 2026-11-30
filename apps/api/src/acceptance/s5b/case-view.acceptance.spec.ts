/**
 * S5b acceptance: what the case read shows after an income mismatch.
 * Covers: AC-S5B-04 (the case's referral names RF_INCOME_MISMATCH as primary, a stale auto-offer is not shown),
 * AC-S5B-05 (a referral keeps its own triggers first and lists the raised one after them).
 */
import type { ApplicationDto } from '@whitebank/core';
import { resetSwitches } from '../../test-utils';
import { S3Ctx, boot5, call, itDb, joelReferred, newCase, payslip, putIncome, shutdown } from './s5b-support';

describe('S5b acceptance: case view data', () => {
  let ctx: S3Ctx;
  beforeAll(async () => {
    if (process.env.DATABASE_URL) ctx = await boot5();
  });
  afterAll(async () => {
    if (ctx) await resetSwitches(ctx.app);
    await shutdown(ctx);
  });

  const caseOf = async (id: string) => (await call(ctx, 'get', `/applications/${id}`, ctx.tokens.paolo)).body as ApplicationDto;

  itDb('AC-S5B-04 the case of a referred Auto-approved application names RF_INCOME_MISMATCH as primary and shows no offer', async () => {
    const id = await newCase(ctx);
    expect((await caseOf(id)).offer).not.toBeNull();
    await putIncome(ctx, id, payslip('120,000.00'));
    const a = await caseOf(id);
    expect(a.status).toBe('Referred');
    expect(a.referral?.primaryTrigger).toBe('RF_INCOME_MISMATCH');
    expect(a.referral?.triggers.map((t) => t.code)).toEqual(['RF_INCOME_MISMATCH']);
    expect(a.offer).toBeNull();
  });

  itDb('AC-S5B-05 a referred case lists the raised trigger after its own and keeps its primary', async () => {
    const id = (await joelReferred(ctx)).id;
    await putIncome(ctx, id, payslip('9,999,999.00'));
    const a = await caseOf(id);
    const codes = a.referral?.triggers.map((t) => t.code) ?? [];
    expect(codes[0]).toBe(a.referral?.primaryTrigger);
    expect(a.referral?.primaryTrigger).not.toBe('RF_INCOME_MISMATCH');
    expect(codes[codes.length - 1]).toBe('RF_INCOME_MISMATCH');
  });
});
