import type { ConsentViewDto, ConsentsDto, HistoryEntryDto } from '@whitebank/core';
import { S3Ctx, S3User, boot3, call, newApplicant, created, fixture, shutdown } from '../s3/s3-support';

export * from '../s3/s3-support';
export { RATIONALE, approveCase, declineCase, recommendedAt } from '../f2/f2-support';

export const TYPES = ['credit_check', 'data_processing', 'terms', 'marketing', 'data_sharing'] as const;
export type ConsentTypeName = (typeof TYPES)[number];
export const REASON = 'borrower withdrew at branch';
export const SIX_ACTIONS = ['recommend', 'approve_referral', 'accept_offer', 'prepare_booking', 'approve_booking', 'retry_booking'];
export { boot3 as boot, shutdown };
export type Ctx = S3Ctx;

export const consentsOf = (ctx: Ctx, id: string, user: S3User = 'paolo') => call(ctx, 'get', `/applications/${id}/consents`, ctx.tokens[user]);
export const grant = (ctx: Ctx, id: string, type: string, user: S3User = 'paolo') =>
  call(ctx, 'post', `/applications/${id}/consents/${type}/grant`, ctx.tokens[user]);
export const revoke = (ctx: Ctx, id: string, type: string, body: unknown = { reason: REASON }, user: S3User = 'paolo') =>
  call(ctx, 'post', `/applications/${id}/consents/${type}/revoke`, ctx.tokens[user], body);
export const one = (body: ConsentsDto, type: string): ConsentViewDto => body.consents.find((c) => c.type === type)!;
export const historyOf = async (ctx: Ctx, id: string): Promise<HistoryEntryDto[]> =>
  (await call(ctx, 'get', `/applications/${id}/history`, ctx.tokens.paolo)).body as HistoryEntryDto[];
export const eventCount = async (ctx: Ctx, id: string): Promise<number> =>
  (await ctx.ds.query(`SELECT count(*)::int AS n FROM consent_events WHERE application_id = $1`, [id]))[0].n;

/** A fresh Auto-approved application created through the real F1 intake (Maria's slot of its own). */
export async function f1Case(ctx: Ctx): Promise<string> {
  return (await created(ctx, await newApplicant(ctx))).id;
}

/** A fixture in the given status with the three F1 consents, pinned to rule set v2. */
export const caseAt = (ctx: Ctx, status: Parameters<typeof fixture>[1]) => fixture(ctx, status);
