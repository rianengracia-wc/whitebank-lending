import { SEED_IDS, testing } from '@whitebank/base';
import type { ApplicationDto } from '@whitebank/core';
import { Ctx, call, created, newApplicant, personaApplicant } from '../support';

export * from '../support';

export const RATIONALE = 'Steady income and a clean repayment record on the thin file';
export const V2 = SEED_IDS.ruleSetV2;
type U = 'paolo' | 'rina' | 'marco' | 'ella';

/** Joel Reyes applies for PHP 200,000.00 over 36 months through the API (thin file, refers). */
export async function joelReferred(ctx: Ctx): Promise<ApplicationDto> {
  return created(ctx, await personaApplicant(ctx, 'joel'), { amount: '200000.00', tenorMonths: 36 });
}

export const recBody = (over: Record<string, unknown> = {}) => ({
  decision: 'counter_offer', amount: '120000.00', tenorMonths: 36, reasonCode: 'OV_MITIGATING_FACTORS', rationale: RATIONALE, ...over,
});

export const recommend = (ctx: Ctx, id: string, body: unknown, user: U = 'paolo') =>
  call(ctx, 'post', `/applications/${id}/recommendation`, ctx.tokens[user], body);

export const approveCase = (ctx: Ctx, id: string, user: U = 'rina') => call(ctx, 'post', `/applications/${id}/approval`, ctx.tokens[user], {});

export const declineCase = (ctx: Ctx, id: string, body: unknown, user: U = 'rina') =>
  call(ctx, 'post', `/applications/${id}/decline`, ctx.tokens[user], body);

/** A fixture in the given status pinned to rule set v2 (the helper default is v1, which carries no authority limits). */
export async function fixture(ctx: Ctx, status: NonNullable<testing.TestApplicationOptions['status']>, over: Partial<testing.TestApplicationOptions> = {}): Promise<string> {
  return testing.createApplicationInStatus(ctx.ds, { status, amount: '200000.00', tenorMonths: 36, ruleSetId: V2, applicantId: await newApplicant(ctx), ...over });
}

/** A Recommended fixture with a counter-offer of the given amount. */
export const recommendedAt = (ctx: Ctx, amount: string, over: Partial<testing.TestApplicationOptions> = {}) =>
  fixture(ctx, 'Recommended', { recommendation: { decision: 'counter_offer', amount, tenorMonths: 36 }, ...over });
