import { z } from 'zod';
import { MONEY_PATTERN } from '@whitebank/core/shared';
import { ApiError, errorMessage } from '../api';
import type { NewDecline, NewRecommendation } from '../resources';

/** The recommendation and decline forms' rules and mapping, as pure functions: tested without rendering. */
export const DECISION_LABELS = {
  approve: 'Approve as requested',
  counter_offer: 'Counter-offer',
  decline: 'Decline',
} as const;

const rationale = z.string().trim().min(10, 'Write at least 10 characters').max(2000, 'Keep it under 2000 characters');

export const recommendationSchema = z
  .object({
    decision: z.enum(['approve', 'counter_offer', 'decline'], { message: 'Choose a decision' }),
    amount: z.string().trim(),
    tenorMonths: z.string().trim(),
    reasonCode: z.string().min(1, 'Choose a reason'),
    rationale,
  })
  .superRefine((v, ctx) => {
    if (v.decision !== 'counter_offer') return;
    if (!MONEY_PATTERN.test(v.amount)) ctx.addIssue({ code: 'custom', path: ['amount'], message: 'Enter an amount with at most two decimals' });
    if (!/^[1-9]\d{0,2}$/.test(v.tenorMonths)) ctx.addIssue({ code: 'custom', path: ['tenorMonths'], message: 'Enter the tenor as a whole number of months' });
  });
export type RecommendationValues = z.infer<typeof recommendationSchema>;
export type RecommendationField = 'decision' | 'amount' | 'tenorMonths' | 'reasonCode' | 'rationale';
const FIELDS: RecommendationField[] = ['decision', 'amount', 'tenorMonths', 'reasonCode', 'rationale'];

export const EMPTY_RECOMMENDATION = { decision: undefined, amount: '', tenorMonths: '', reasonCode: '', rationale: '' } as unknown as RecommendationValues;

/** The request body; only a counter-offer carries terms, and money stays a string. */
export function toNewRecommendation(v: RecommendationValues): NewRecommendation {
  return {
    decision: v.decision,
    ...(v.decision === 'counter_offer' ? { amount: v.amount.trim(), tenorMonths: Number(v.tenorMonths) } : {}),
    reasonCode: v.reasonCode,
    rationale: v.rationale.trim(),
  };
}

export const declineSchema = z.object({ reasonCode: z.string().min(1, 'Choose a reason'), rationale });
export type DeclineValues = z.infer<typeof declineSchema>;
export const toNewDecline = (v: DeclineValues): NewDecline => ({ reasonCode: v.reasonCode, rationale: v.rationale.trim() });

/** Field errors go beside their fields; anything that names no known field is one message for the whole form. */
export function placeFieldErrors<F extends string>(e: unknown, fields: readonly F[]): { fields: [F, string][]; message: string | null } {
  const placed: [F, string][] = [];
  if (e instanceof ApiError) {
    for (const [field, message] of Object.entries(e.fieldErrors)) if ((fields as readonly string[]).includes(field)) placed.push([field as F, message]);
  }
  return { fields: placed, message: placed.length ? null : errorMessage(e) };
}

export const placeRecommendationError = (e: unknown) => placeFieldErrors(e, FIELDS);
export const placeDeclineError = (e: unknown) => placeFieldErrors(e, ['reasonCode', 'rationale'] as const);
/** What still blocks the Decline button, in words; null when nothing does. */
export function declineHint(reasonCode: string, rationale: string): string | null {
  const missing = [reasonCode ? null : 'choose a reason', rationale.trim().length >= 10 ? null : 'write a rationale of at least 10 characters'].filter(Boolean);
  return missing.length ? `To decline, ${missing.join(' and ')}.` : null;
}
