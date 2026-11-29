import { describe, expect, it } from 'vitest';
import { can } from '@whitebank/core/shared';
import { application, history } from '../test-support';
import { acceptedBy, consentLine, historyLine, nextAction, showDecisionCard, loanTerms } from './case-model';

const allowed = (role: Parameters<typeof can>[0]) => (a: Parameters<typeof can>[1]) => can(role, a);

describe('nextAction: the one action that fits the status and the role', () => {
  it('a loan officer accepts the offer of an auto-approved case', () => {
    expect(nextAction(application({ status: 'Auto-approved' }), allowed('loan_officer'))?.path).toBe('accept-offer');
  });

  it('loan ops prepares an accepted offer, and the supervisor approves a pending booking with an idempotency key', () => {
    expect(nextAction(application({ status: 'Offer accepted' }), allowed('loan_ops'))?.path).toBe('booking');
    const approve = nextAction(application({ status: 'Pending booking approval' }), allowed('loan_ops_supervisor'));
    expect(approve?.path).toBe('booking/approve');
    expect(approve?.idempotent).toBe(true);
  });

  it('offers nothing to the wrong role or in a closed status', () => {
    expect(nextAction(application({ status: 'Auto-approved' }), allowed('approver'))).toBeNull();
    expect(nextAction(application({ status: 'Pending booking approval' }), allowed('loan_officer'))).toBeNull();
    expect(nextAction(application({ status: 'Booked' }), allowed('loan_ops_supervisor'))).toBeNull();
    expect(nextAction(application({ status: 'Declined' }), allowed('loan_officer'))).toBeNull();
  });
});

describe('case wording', () => {
  it('says what happened in words, not action codes, and the new status only when it changed', () => {
    const accepted = { ...history[0], action: 'accept_offer', fromStatus: 'Auto-approved' as const, toStatus: 'Offer accepted' as const };
    expect(historyLine(accepted)).toBe('Offer accepted by Paolo Tan, now Offer accepted');
    expect(historyLine({ ...accepted, action: 'note', fromStatus: 'Booked', toStatus: 'Booked' })).toBe('note by Paolo Tan');
  });

  it('finds who accepted the offer from the history, and nobody when it is missing', () => {
    expect(acceptedBy([{ ...history[0], action: 'accept_offer', actorName: 'Paolo Tan' }])).toBe('Paolo Tan');
    expect(acceptedBy(history)).toBeUndefined();
    expect(acceptedBy(null)).toBeUndefined();
  });

  it('words a consent with its terms version and channel', () => {
    expect(consentLine({ type: 'credit_check', grantedAt: '2026-11-28T01:00:00Z', termsVersion: 'v3.2', channel: 'staff' })).toEqual({
      label: 'Credit check',
      detail: 'terms v3.2, via staff',
    });
  });
});
describe('AC-F2-06 the decision card', () => {
  const app = (status: string) => ({ status }) as never;
  it('is hidden for the officer on a referred case (the review shows it) and shown otherwise', () => {
    expect(showDecisionCard(app('Referred'), true)).toBe(false);
    expect(showDecisionCard(app('Referred'), false)).toBe(true);
    expect(showDecisionCard(app('Approved'), true)).toBe(true);
  });
});

describe('AC-F2-19 loan terms', () => {
  it('uses the offered terms of a counter-offer, else the request', () => {
    const base = { amount: '200000.00', tenorMonths: 36 };
    expect(loanTerms({ ...base, offer: { amount: '120000.00', tenorMonths: 24, annualRate: '12.00' } } as never)).toEqual({ amount: '120000.00', tenorMonths: 24 });
    expect(loanTerms({ ...base, offer: null } as never)).toEqual(base);
  });
});
