import { can, isWithdrawable, type Role, type ApplicationDto, type ConsentDto, type DecisionOutcome, type HistoryEntryDto } from '@whitebank/core/shared';import type { CaseActionPath, CloseKind } from '../resources';

/** What a case screen says, decided here so components only render it. Pure functions: tested without rendering. */

export const OUTCOME_WORDS: Record<DecisionOutcome, string> = {
  auto_approve: 'Auto-approved by the rules',
  refer: 'Referred for review',
  decline: 'Declined',
};

export const CONSENT_WORDS: Record<string, string> = {
  credit_check: 'Credit check',
  data_processing: 'Data processing',
  terms: 'Terms and conditions',
};

const ACTION_WORDS: Record<string, string> = {
  accept_offer: 'Offer accepted',
  prepare_booking: 'Booking prepared',
  approve_booking: 'Booking approved',
};

/** What the loan is about: the offered terms once there is an offer (a counter-offer differs from the request), else the request. */
export function loanTerms(app: ApplicationDto): { amount: string; tenorMonths: number } {
  return app.offer ? { amount: app.offer.amount, tenorMonths: app.offer.tenorMonths } : { amount: app.amount, tenorMonths: app.tenorMonths };
}

/** The referral review already shows the score and reason codes, so the separate Decision card would repeat them. */
export function showDecisionCard(app: ApplicationDto, canRecommend: boolean, approverReview = false): boolean {
  if (approverReview) return false; // the approver's review prints the same evidence in its own disclosures
  return !(canRecommend && (app.status === 'Referred' || app.status === 'Recommended'));
}

/** The label and terms of the headline figure: the request until an offer exists. */
export function headline(app: ApplicationDto): { label: string; amount: string; tenorMonths: number } {
  return { label: app.offer ? 'Offered' : 'Requested', ...loanTerms(app) };
}

/** The back link and the nav entry that stay active, from where the user came from (`?from=`). */
export function backTarget(from: string | undefined, role: Role): { href: string; label: string; nav: string } {
  if (from === 'approvals' && can(role, 'view_approval_queue')) return { href: '/approvals', label: 'Back to Approvals', nav: '/approvals' };
  if (from === 'referrals' && can(role, 'view_referral_queue')) return { href: '/referrals', label: 'Back to Referrals', nav: '/referrals' };
  if (from === 'booking-failed' && can(role, 'view_booking_failed_queue')) return { href: '/booking-failed', label: 'Back to Booking failed', nav: '/booking-failed' };
  if (from === 'compliance' && can(role, 'view_compliance_queue')) return { href: '/compliance', label: 'Back to Compliance queue', nav: '/compliance' };
  return { href: '/applications', label: 'All applications', nav: '/applications' };
}

/** The nav path to highlight: a case opened from a queue keeps that queue active. */
export function navPath(pathname: string, from: string | null | undefined, role: Role): string {
  return /^\/applications\/(?!new(\/|$))/.test(pathname) ? backTarget(from ?? undefined, role).nav : pathname;
}

const DONE_WORDS: Record<string, string> = { 'accept-offer': 'Offer accepted', booking: 'Booking prepared', 'booking/approve': 'Booking approved' };
/** The note after an action: "Booking approved Nov 29, 2026, 9:16 AM", the date already formatted by the caller. */
export const actionDoneMessage = (path: string, when: string): string => `${DONE_WORDS[path] ?? path} ${when}`;

/** Consents that share one timestamp, terms version and channel read as a checklist and a single line. */
export function consentSummary(consents: ConsentDto[], when: (iso: string) => string): { names: string[]; line: string | null; each: { label: string; detail: string }[] } {
  const first = consents[0];
  const same = !!first && consents.every((c) => c.grantedAt === first.grantedAt && c.termsVersion === first.termsVersion && c.channel === first.channel);
  const names = consents.map((c) => CONSENT_WORDS[c.type] ?? c.type);
  if (same) return { names, line: `Granted via ${first.channel}, ${when(first.grantedAt)}, terms v${first.termsVersion.replace(/^v/i, '')}`, each: [] };
  return { names, line: null, each: consents.map((c) => ({ label: CONSENT_WORDS[c.type] ?? c.type, detail: `${when(c.grantedAt)}, ${consentLine(c).detail}` })) };
}

/** Rules split for the evidence list: the ones that failed stand out, the passed ones collapse to a count. */
/** A rule whose data was not available (`evaluated: false`) is neither passed nor failed: it is listed apart so a count of passed checks stays honest. */
export function ruleGroups<T extends { passed: boolean; evaluated?: false }>(rules: T[]): { failed: T[]; passed: T[]; notEvaluated: T[]; passedLine: string | null } {
  const notEvaluated = rules.filter((r) => r.evaluated === false);
  const failed = rules.filter((r) => r.evaluated !== false && !r.passed);
  const passed = rules.filter((r) => r.evaluated !== false && r.passed);
  return { failed, passed, notEvaluated, passedLine: passed.length ? `${passed.length} ${passed.length === 1 ? 'check' : 'checks'} passed` : null };
}

export function historyLine(h: HistoryEntryDto): string {
  const now = h.fromStatus !== h.toStatus && h.toStatus ? `, now ${h.toStatus}` : '';
  return `${ACTION_WORDS[h.action] ?? h.action} by ${h.actorName}${now}`;
}

/** The application carries the accepting user's id; the history carries the name. */
export function acceptedBy(history: HistoryEntryDto[] | null): string | undefined {
  return history?.find((h) => h.action === 'accept_offer')?.actorName;
}

export function consentLine(c: ConsentDto): { label: string; detail: string } {
  return { label: CONSENT_WORDS[c.type] ?? c.type, detail: `terms ${c.termsVersion}, via ${c.channel}` };
}
export interface CaseAction {
  label: string;
  title: string;
  description: string;
  path: CaseActionPath;
  idempotent?: boolean;
}

/** The one action that fits the status and the role (cosmetic: the API decides). */
export function nextAction(app: ApplicationDto, can_: (a: Parameters<typeof can>[1]) => boolean): CaseAction | null {
  if (app.readOnly) return null; // a case under Compliance review offers no action to anyone (AC-S3-18)
  if ((app.status === 'Auto-approved' || app.status === 'Approved') && can_('accept_offer'))
    return {
      label: 'Accept offer',
      title: 'Accept this offer?',
      description: 'This records the offer as accepted on the borrower’s behalf (simulated e-signature).',
      path: 'accept-offer',
    };
  if (app.status === 'Offer accepted' && can_('prepare_booking'))
    return {
      label: 'Prepare booking',
      title: 'Prepare this booking?',
      description: 'The booking will wait for a different supervisor to approve it. No loan account is created yet.',
      path: 'booking',
    };
  if (app.status === 'Pending booking approval' && can_('approve_booking'))
    return {
      label: 'Approve booking',
      title: 'Approve this booking?',
      description: 'This creates the loan account and the disbursement (simulated). It cannot be undone.',
      path: 'booking/approve',
      idempotent: true,
    };
  return null;
}

/** Withdraw and cancel: only a loan officer, only on a withdrawable case that is not under Compliance review (the API decides again). */
export const CLOSURE_ACTIONS: { kind: CloseKind; label: string; title: string; description: string }[] = [
  { kind: 'withdraw', label: 'Withdraw case', title: 'Withdraw this case?', description: 'Use this when the borrower asked to stop. The case closes and cannot be reopened; a new application is needed.' },
  { kind: 'cancel', label: 'Cancel case', title: 'Cancel this case?', description: 'Use this when the bank stops the case. The case closes and cannot be reopened; a new application is needed.' },
];

export function closureActions(app: ApplicationDto, allowed: (a: 'close_case') => boolean): typeof CLOSURE_ACTIONS {
  return allowed('close_case') && isWithdrawable(app.status) && !app.readOnly ? CLOSURE_ACTIONS : [];
}

/** The offer is open for acceptance only while it is Auto-approved or Approved; then its expiry is worth showing. `lapsed` is an expiry time that has passed but not yet been swept (the case becomes Expired when it is next read). */
export function openOfferExpiry(app: ApplicationDto, now: Date = new Date()): { at: string; lapsed: boolean } | null {
  if ((app.status !== 'Auto-approved' && app.status !== 'Approved') || !app.offer?.expiresAt) return null;
  return { at: app.offer.expiresAt, lapsed: new Date(app.offer.expiresAt).getTime() <= now.getTime() };
}

/** Cases that already have an accepted offer: closing one stops the booking that may have been prepared. */
export const stopsBooking = (app: ApplicationDto): boolean => app.status === 'Offer accepted' || app.status === 'Pending booking approval';

/** The sentence under the header of a closed case, the date already formatted by the caller. */
export function closureLine(app: ApplicationDto, when: (iso: string) => string): string | null {
  const c = app.closure;
  if (!c) return null;
  if (c.kind === 'Expired') return `The offer expired on ${when(c.at)} without being accepted.`;
  return `${c.kind} by ${c.byName ?? 'a loan officer'} on ${when(c.at)}.\nReason: ${c.reason}`;
}
