import { randomUUID } from 'node:crypto';
import type { ConsentsDto, ConsentViewDto, HistoryEntryDto } from '@whitebank/core';
import { S3Ctx, boot3, call, countRows, historyCount, newApplicant } from '../s3/s3-support';

export * from '../s3/s3-support';
export { boot3 };
export { approveCase, declineCase, RATIONALE } from '../f2/f2-support';
export { testing } from '@whitebank/base';

export const REASON = 'borrower withdrew at branch';
export const NOT_OFFICER = ['rina', 'marco', 'ella', 'diane', 'demo'] as const;
export const SIX_ACTIONS = ['recommend', 'approve_referral', 'accept_offer', 'prepare_booking', 'approve_booking', 'retry_booking'];
type U = keyof S3Ctx['tokens'];

export const view = (ctx: S3Ctx, id: string, user: U = 'paolo') => call(ctx, 'get', `/applications/${id}/consents`, ctx.tokens[user]);
export const grant = (ctx: S3Ctx, id: string, type: string, user: U = 'paolo') =>
  call(ctx, 'post', `/applications/${id}/consents/${type}/grant`, ctx.tokens[user]);
/** Pass NO_REASON to send a body with no `reason` field (undefined would take the default). */
export const NO_REASON = Symbol('no reason');
export const revoke = (ctx: S3Ctx, id: string, type: string, reason: unknown = REASON, user: U = 'paolo') =>
  call(ctx, 'post', `/applications/${id}/consents/${type}/revoke`, ctx.tokens[user], reason === NO_REASON ? {} : { reason });

export async function consentsOf(ctx: S3Ctx, id: string): Promise<ConsentsDto> {
  const res = await view(ctx, id);
  if (res.status !== 200) throw new Error(`consents read failed with ${res.status}: ${JSON.stringify(res.body)}`);
  return res.body as ConsentsDto;
}
export async function consentOf(ctx: S3Ctx, id: string, type: string): Promise<ConsentViewDto> {
  const c = (await consentsOf(ctx, id)).consents.find((x) => x.type === type);
  if (!c) throw new Error(`no ${type} consent in the view`);
  return c;
}
export const eventCount = (ctx: S3Ctx, id: string) => countRows(ctx, 'consent_events', id);
export const historyOf = async (ctx: S3Ctx, id: string) => (await call(ctx, 'get', `/applications/${id}/history`, ctx.tokens.paolo)).body as HistoryEntryDto[];
export const text = (body: unknown) => JSON.stringify(body);
export const ok = (status: number) => status === 200 || status === 201;
export { historyCount, newApplicant, randomUUID };
