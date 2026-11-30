import { compareMoney, type ApplicationDto, type ReferralDto } from '@whitebank/core/shared';

/** What the referral screens say and decide, as pure functions: tested without rendering. The components format money and dates. */

/** The referral trigger codes in words. A code that is not listed is shown as its staff text by the caller. */
export const TRIGGER_WORDS: Record<string, string> = {
  RF_THIN_FILE: 'Thin credit file',
  RF_AMOUNT_ABOVE_LIMIT: 'Amount above the automatic limit',
  RF_GREY_ZONE: 'Score in the review range',
  RF_BUREAU_UNAVAILABLE: 'Credit bureau unavailable',
  RF_KYC_UNAVAILABLE: 'KYC/AML screening unavailable',
  RF_INCOME_MISMATCH: 'Income does not match the payslip',
};

const TRIGGER_CLAUSES: Record<string, string> = {
  RF_THIN_FILE: 'the credit file is thin',
  RF_AMOUNT_ABOVE_LIMIT: 'the amount is above the automatic limit',
  RF_GREY_ZONE: 'the score is in the review range',
  RF_BUREAU_UNAVAILABLE: 'the credit bureau could not be reached, so there is no score',
  RF_KYC_UNAVAILABLE: 'KYC/AML screening could not be reached',
  RF_INCOME_MISMATCH: 'the income does not match the payslip',
};

export function triggerWords(code: string | null): string {
  return code ? (TRIGGER_WORDS[code] ?? code) : '';
}

/** One sentence naming every trigger, the primary one first: "Referred because the credit file is thin and the amount is above the automatic limit". */
export function triggerSentence(referral: ReferralDto | null): string {
  const clauses = (referral?.triggers ?? []).map((t) => TRIGGER_CLAUSES[t.code] ?? t.staffText.toLowerCase());
  if (clauses.length === 0) return 'Referred for review';
  const [last, ...before] = [...clauses].reverse();
  return `Referred because ${before.length ? `${[...before].reverse().join(', ')} and ${last}` : last}`;
}

const HOUR = 3_600_000;

/** "just now", "3 h ago" or "2 days ago" since an instant; `now` is a parameter so the function is pure. */
export function elapsedText(fromIso: string, now: Date): string {
  const hours = Math.floor((now.getTime() - new Date(fromIso).getTime()) / HOUR);
  if (hours < 1) return 'just now';
  if (hours < 24) return `${hours} h ago`;
  const days = Math.floor(hours / 24);
  return `${days} ${days === 1 ? 'day' : 'days'} ago`;
}

export interface SlaInfo {
  target: string;
  elapsed: string;
  /** True once more than the one business day target has passed. Informational only: nothing is blocked or alerted (A35). */
  past: boolean;
}

/** The referral SLA: a target of one business day (weekends and holidays are not modelled) beside the elapsed time. */
export function slaInfo(referredAtIso: string | null, now: Date): SlaInfo | null {
  if (!referredAtIso) return null;
  const hours = (now.getTime() - new Date(referredAtIso).getTime()) / HOUR;
  return { target: 'Target: 1 business day', elapsed: elapsedText(referredAtIso, now), past: hours > 24 };
}

/** True when an amount is above a limit. Both are money strings, compared by digits, never as numbers. */
export function isAboveLimit(amount: string, limit: string | null): boolean {
  return limit !== null && compareMoney(amount, limit) === 1;
}

export interface TermsChange {
  amount: 'same' | 'lower' | 'higher';
  tenor: 'same' | 'shorter' | 'longer';
  rate: 'same' | 'changed';
}

/** How an offer differs from the request, in words the screen can mark; no amount of difference is computed. */
export function termsChange(
  request: { amount: string; tenorMonths: number; annualRate: string },
  offer: { amount: string; tenorMonths: number; annualRate: string },
): TermsChange {
  const byAmount = compareMoney(offer.amount, request.amount);
  return {
    amount: byAmount === 0 ? 'same' : byAmount < 0 ? 'lower' : 'higher',
    tenor: offer.tenorMonths === request.tenorMonths ? 'same' : offer.tenorMonths < request.tenorMonths ? 'shorter' : 'longer',
    rate: offer.annualRate === request.annualRate ? 'same' : 'changed',
  };
}

export type ApproverCaseState =
  | { kind: 'decide'; aboveLimit: boolean }
  | { kind: 'escalated' }
  | { kind: 'approved' }
  | { kind: 'declined' }
  | { kind: 'blocked'; reason: string };

/**
 * What an approver can do with a case. Cosmetic: the API decides and refuses an approval above the limit by escalating
 * it. The amount decided on is the recommended counter-offer, or the request.
 */
export function approverCaseState(app: ApplicationDto, userId: string): ApproverCaseState {
  if (app.status === 'Escalated') return { kind: 'escalated' };
  if (app.status === 'Approved' || app.status === 'Offer accepted' || app.status === 'Pending booking approval' || app.status === 'Booked') {
    return { kind: 'approved' };
  }
  if (app.status === 'Declined') return { kind: 'declined' };
  if (app.status !== 'Recommended' || !app.recommendation) return { kind: 'blocked', reason: 'This case has no recommendation yet.' };
  if (app.recommendation.authorId === userId) return { kind: 'blocked', reason: 'You recommended this case, so another approver must decide it.' };
  if (app.authorityLimit === null) return { kind: 'blocked', reason: 'You have no approval limit configured.' };
  const amount = app.recommendation.decision === 'counter_offer' && app.recommendation.amount ? app.recommendation.amount : app.amount;
  return { kind: 'decide', aboveLimit: isAboveLimit(amount, app.authorityLimit) };
}

export type OfferState = { kind: 'accept' } | { kind: 'accepted' } | { kind: 'waiting'; reason: string } | { kind: 'none' };

/** The offer card of a case: whether the loan officer may mark it accepted, and the reason when not. */
export function offerState(app: ApplicationDto, canAccept: boolean): OfferState {
  if (app.offerAcceptedAt) return { kind: 'accepted' };
  if (app.status === 'Auto-approved' || app.status === 'Approved') return canAccept ? { kind: 'accept' } : { kind: 'none' };
  if (app.status === 'Referred') return { kind: 'waiting', reason: 'The offer is not available until the case has been recommended and approved.' };
  if (app.status === 'Recommended') return { kind: 'waiting', reason: 'The offer is not available until the approver approves it.' };
  if (app.status === 'Escalated') return { kind: 'waiting', reason: 'The case is escalated and waits for a higher authority.' };
  return { kind: 'none' };
}
/** The rule names in staff words. The sanctions screen is not named (the inputs summary never carries it by name either). */
export const RULE_WORDS: Record<string, string> = {
  age: 'Applicant age',
  sanctions: 'Screening checks',
  existing_default: 'No existing default',
  debt_to_income: 'Debt-to-income ratio',
};
export const ruleWords = (rule: string): string => RULE_WORDS[rule] ?? rule;

export const BUREAU_FILE_WORDS = { full: 'Full file', thin: 'Thin file', none: 'No file' } as const;

/** True when any term differs from the request, so the card shows the request beside the offer. */
export const termsDiffer = (c: TermsChange): boolean => c.amount !== 'same' || c.tenor !== 'same' || c.rate !== 'same';

export const yearsText = (n: number): string => `${n} ${n === 1 ? 'year' : 'years'}`;
