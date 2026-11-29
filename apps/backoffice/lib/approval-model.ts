import type { ApplicationDto, QueueRowDto } from '@whitebank/core/shared';

/** What the approver's queue says, as pure functions: tested without rendering. */

/** The terms an approver would approve in a queue row: the counter-offer when there is one, else the request. */
export function recommendedTerms(row: QueueRowDto): { amount: string; tenorMonths: number } {
  const r = row.recommendation;
  return r?.decision === 'counter_offer' && r.amount && r.tenorMonths ? { amount: r.amount, tenorMonths: r.tenorMonths } : { amount: row.amount, tenorMonths: row.tenorMonths };
}

/** A negative headroom (her limit minus the amount) means the amount is above her limit. */
/** The queue's limit line: words only, the amount of headroom is not needed to decide. */
export const limitWords = (headroom: string | null): string | null => (headroom === null ? null : isAboveLimitHeadroom(headroom) ? 'Above your limit' : 'Within your limit');

export const isAboveLimitHeadroom = (headroom: string | null): boolean => headroom !== null && headroom.startsWith('-');


export interface Terms {
  amount: string;
  tenorMonths: number;
  annualRate: string;
}

/** The terms the approver decides on: the recommended counter-offer, or the request. The rate is the product's. */
export function decidedTerms(app: ApplicationDto): Terms {
  const r = app.recommendation;
  return r?.decision === 'counter_offer' && r.amount && r.tenorMonths
    ? { amount: r.amount, tenorMonths: r.tenorMonths, annualRate: app.annualRate }
    : { amount: app.amount, tenorMonths: app.tenorMonths, annualRate: app.annualRate };
}

/** The amount and limit an Escalated banner names: the recorded escalation, else the amount and her limit now. Null when unknown. */
export function escalationFacts(app: ApplicationDto): { amount: string; limit: string } | null {
  if (app.approval?.outcome === 'escalated') return { amount: app.approval.amount, limit: app.approval.limit };
  return app.authorityLimit ? { amount: decidedTerms(app).amount, limit: app.authorityLimit } : null;
}

export const CHANGE_WORDS = { lower: 'lower than requested', higher: 'higher than requested', shorter: 'shorter than requested', longer: 'longer than requested', changed: 'changed' } as const;
