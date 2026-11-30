import { describe, expect, it } from 'vitest';
import { can } from '@whitebank/core/shared';
import { application, history } from '../../test-support';
import { acceptedBy, actionDoneMessage, backTarget, consentLine, consentSummary, closureActions, closureLine, headline, historyLine, navPath, openOfferExpiry, nextAction, ruleGroups, showDecisionCard, loanTerms } from './case-model';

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

describe('case page wayfinding and wording', () => {
  it('backTarget follows where the user came from and falls back to all applications', () => {
    expect(backTarget('approvals', 'approver')).toEqual({ href: '/approvals', label: 'Back to Approvals', nav: '/approvals' });
    expect(backTarget('referrals', 'loan_officer').label).toBe('Back to Referrals');
    expect(backTarget('approvals', 'loan_officer').label).toBe('All applications');
    expect(backTarget(undefined, 'approver').nav).toBe('/applications');
  });
  it('navPath keeps the origin queue active on a case only', () => {
    expect(navPath('/applications/abc', 'approvals', 'approver')).toBe('/approvals');
    expect(navPath('/applications/abc', null, 'approver')).toBe('/applications');
    expect(navPath('/applications/new', 'approvals', 'approver')).toBe('/applications/new');
    expect(navPath('/booking', 'approvals', 'approver')).toBe('/booking');
  });
  it('headline says Requested before an offer and Offered after, with the offered terms', () => {
    expect(headline(application({ offer: null }))).toMatchObject({ label: 'Requested' });
    expect(headline(application({ offer: { amount: '90000.00', tenorMonths: 12, annualRate: '0.12', expiresAt: null } }))).toEqual({ label: 'Offered', amount: '90000.00', tenorMonths: 12 });
  });
  it('the approver review hides the system Decision card', () => {
    expect(showDecisionCard(application({ status: 'Recommended' }), false, true)).toBe(false);
  });
  it('actionDoneMessage reads as a past-tense fact', () => {
    expect(actionDoneMessage('booking/approve', 'Nov 29, 2026, 9:16 AM')).toBe('Booking approved Nov 29, 2026, 9:16 AM');
    expect(actionDoneMessage('accept-offer', 'x')).toBe('Offer accepted x');
    expect(actionDoneMessage('booking', 'x')).toBe('Booking prepared x');
  });
  it('consentSummary folds identical consents into one line and lists differing ones', () => {
    const c = (type: string, over = {}) => ({ type, grantedAt: '2026-11-28T01:00:00.000Z', termsVersion: '3.2', channel: 'staff', ...over }) as never;
    const same = consentSummary([c('credit_check'), c('terms')], () => 'Nov 28');
    expect(same.names).toEqual(['Credit check', 'Terms and conditions']);
    expect(same.line).toBe('Granted via staff, Nov 28, terms v3.2');
    const diff = consentSummary([c('credit_check'), c('terms', { termsVersion: '3.3' })], () => 'Nov 28');
    expect(diff.line).toBeNull();
    expect(diff.each[1].detail).toBe('Nov 28, terms 3.3, via staff');
  });
  it('ruleGroups puts failures first and collapses the passed ones to a count', () => {
    const g = ruleGroups([{ passed: true }, { passed: false }, { passed: true }]);
    expect(g.failed).toHaveLength(1);
    expect(g.passedLine).toBe('2 checks passed');
    expect(ruleGroups([{ passed: true }]).passedLine).toBe('1 check passed');
    expect(ruleGroups([{ passed: false }]).passedLine).toBeNull();
  });
});

describe('rules whose data was not available (AC-S3-04)', () => {
  it('ruleGroups lists a not-evaluated rule apart and does not count it as passed', () => {
    const g = ruleGroups([{ passed: true }, { passed: true, evaluated: false as const }, { passed: false }]);
    expect(g.passed).toHaveLength(1);
    expect(g.failed).toHaveLength(1);
    expect(g.notEvaluated).toHaveLength(1);
    expect(g.passedLine).toBe('1 check passed');
  });
});

describe('closure (AC-S2B-20, 21)', () => {
  it('offers withdraw and cancel only to a loan officer on a withdrawable case outside Compliance review', () => {
    expect(closureActions(application({ status: 'Referred' }), allowed('loan_officer')).map((a) => a.kind)).toEqual(['withdraw', 'cancel']);
    expect(closureActions(application({ status: 'Referred' }), allowed('approver'))).toEqual([]);
    expect(closureActions(application({ status: 'Booked' }), allowed('loan_officer'))).toEqual([]);
    expect(closureActions(application({ status: 'Escalated', readOnly: true }), allowed('loan_officer'))).toEqual([]);
  });

  it('shows the expiry only while the offer is open', () => {
    const offer = { amount: '1.00', tenorMonths: 6, annualRate: '12.00', expiresAt: '2026-12-06T00:00:00.000Z' };
    const before = new Date('2026-12-01T00:00:00.000Z');
    expect(openOfferExpiry(application({ status: 'Approved', offer }), before)).toEqual({ at: offer.expiresAt, lapsed: false });
    expect(openOfferExpiry(application({ status: 'Approved', offer }), new Date(offer.expiresAt))).toEqual({ at: offer.expiresAt, lapsed: true });
    expect(openOfferExpiry(application({ status: 'Offer accepted', offer }))).toBeNull();
    expect(openOfferExpiry(application({ status: 'Auto-approved', offer: { ...offer, expiresAt: null } }))).toBeNull();
  });

  it('words the closure of each terminal status', () => {
    const when = (iso: string) => `@${iso.slice(0, 10)}`;
    const at = '2026-11-29T03:00:00.000Z';
    expect(closureLine(application(), when)).toBeNull();
    expect(closureLine(application({ status: 'Withdrawn', closure: { kind: 'Withdrawn', reason: 'Changed mind', byName: 'Paolo Tan', at } }), when)).toBe('Withdrawn by Paolo Tan on @2026-11-29.\nReason: Changed mind');
    expect(closureLine(application({ status: 'Expired', closure: { kind: 'Expired', reason: 'Offer validity elapsed', byName: null, at } }), when)).toBe('The offer expired on @2026-11-29 without being accepted.');
  });
});

describe('S15a terms in force and who prepares', () => {
  const offer = (amount: string, tenorMonths: number) => ({ amount, tenorMonths, annualRate: '12.00', expiresAt: null });

  it('AC-S15A-01 the terms in force are the offer once there is one, else the request', () => {
    const counter = application({ amount: '200000.00', tenorMonths: 36, offer: offer('120000.00', 36) });
    expect(loanTerms(counter)).toEqual({ amount: '120000.00', tenorMonths: 36 });
    expect(loanTerms(application({ amount: '200000.00', tenorMonths: 36, offer: null }))).toEqual({ amount: '200000.00', tenorMonths: 36 });
    expect(loanTerms(application({ amount: '200000.00', tenorMonths: 36, offer: offer('120000.00', 24) })).tenorMonths).toBe(24);
  });

  it('AC-S15A-13 only loan ops is offered Prepare booking; the supervisor still approves', () => {
    const accepted = application({ status: 'Offer accepted' });
    expect(nextAction(accepted, allowed('loan_ops'))?.path).toBe('booking');
    for (const role of ['loan_ops_supervisor', 'loan_officer', 'approver', 'compliance', 'collections', 'demo_operator'] as const) {
      expect(nextAction(accepted, allowed(role))).toBeNull();
    }
    expect(nextAction(application({ status: 'Pending booking approval' }), allowed('loan_ops_supervisor'))?.path).toBe('booking/approve');
    expect(nextAction(application({ status: 'Pending booking approval' }), allowed('loan_ops'))).toBeNull();
  });
});
