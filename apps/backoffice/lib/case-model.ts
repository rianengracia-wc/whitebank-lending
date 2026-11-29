import { can, type ApplicationDto, type ConsentDto, type DecisionOutcome, type HistoryEntryDto } from '@whitebank/core/shared';import type { CaseActionPath } from './resources';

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
export function showDecisionCard(app: ApplicationDto, canRecommend: boolean): boolean {
  return !(canRecommend && (app.status === 'Referred' || app.status === 'Recommended'));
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
