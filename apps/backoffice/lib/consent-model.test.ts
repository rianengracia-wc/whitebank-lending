import { describe, expect, it } from 'vitest';
import type { ConsentViewDto, ConsentsDto } from '@whitebank/core/shared';
import { blockedNotice, canSeeConsentRecords, consentDetail, consentsChanged, controlFor, revokeEffect, reasonError, recordRowView, recordsHeading, recordsQuery, trailLine } from './consent-model';

const when = (iso: string) => `at ${iso.slice(0, 10)}`;
const view = (over: Partial<ConsentViewDto>): ConsentViewDto => ({
  type: 'credit_check', status: 'active', revocable: true, availableAction: 'revoke', termsVersion: 'v3.2', text: 'SIMULATED SAMPLE TEXT.', simulated: true,
  channel: 'staff', changedAt: '2026-11-29T01:00:00.000Z', trail: [], ...over,
});

describe('reason (AC-S10B-12, 23)', () => {
  it('needs 3 to 500 characters once trimmed', () => {
    expect(reasonError('')).not.toBeNull();
    expect(reasonError('   ')).not.toBeNull();
    expect(reasonError('ab')).not.toBeNull();
    expect(reasonError('x'.repeat(501))).not.toBeNull();
    expect(reasonError(' borrower withdrew ')).toBeNull();
    expect(reasonError('x'.repeat(500))).toBeNull();
  });
});

describe('controls by role (AC-S10B-23)', () => {
  it('shows Revoke or Grant to a loan officer only, following the API', () => {
    expect(controlFor(view({}), 'loan_officer')).toBe('revoke');
    expect(controlFor(view({ status: 'revoked', availableAction: 'grant' }), 'loan_officer')).toBe('grant');
    expect(controlFor(view({ type: 'terms', availableAction: null }), 'loan_officer')).toBeNull();
    for (const role of ['approver', 'loan_ops', 'loan_ops_supervisor', 'compliance', 'demo_operator'] as const) {
      expect(controlFor(view({}), role)).toBeNull();
      expect(controlFor(view({ status: 'not_given', availableAction: 'grant' }), role)).toBeNull();
    }
  });
});

describe('blocked-actions notice (AC-S10B-24)', () => {
  const six: ConsentsDto['blocks'] = ['recommend', 'approve_referral', 'accept_offer', 'prepare_booking', 'approve_booking', 'retry_booking'];
  it('is absent when nothing blocks and names the consent and every action when something does', () => {
    expect(blockedNotice({ blocks: [], blockedBy: [] })).toBeNull();
    const text = blockedNotice({ blocks: six, blockedBy: ['credit_check', 'data_processing'] })!;
    expect(text).toContain('credit check and data processing');
    for (const w of ['recommend', 'approve a referral', 'accept the offer', 'prepare a booking', 'approve a booking', 'retry a booking']) expect(text).toContain(w);
  });
});

describe('trail and detail wording', () => {
  it('states who, when, version and channel, and the reason of a revocation', () => {
    const base = { termsVersion: 'v3.2', channel: 'staff', actorName: 'Paolo Tan', at: '2026-11-29T02:00:00.000Z' };
    expect(trailLine({ ...base, action: 'granted', reason: null }, when)).toBe('Granted by Paolo Tan, at 2026-11-29, terms v3.2, via staff');
    expect(trailLine({ ...base, action: 'revoked', reason: 'withdrew at branch' }, when)).toBe('Revoked by Paolo Tan, at 2026-11-29, terms v3.2, via staff. Reason: withdrew at branch');
    expect(trailLine({ ...base, action: 'granted', reason: null, actorName: null }, when)).toContain('Unknown user');
  });

  it('says nothing under a consent never given, and since when and which version otherwise (the status word sits beside the name)', () => {
    expect(consentDetail(view({ status: 'not_given', changedAt: null, termsVersion: null }), when)).toBeNull();
    expect(consentDetail(view({ status: 'revoked' }), when)).toBe('Since at 2026-11-29, terms v3.2');
  });
});

describe('consent records (AC-S10B-26, 29)', () => {
  it('builds the filter query string, empty without filters', () => {
    expect(recordsQuery('', '')).toBe('');
    expect(recordsQuery('revoked', '')).toBe('?status=revoked');
    expect(recordsQuery('revoked', 'marketing')).toBe('?status=revoked&type=marketing');
  });

  it('words the heading for none, all and capped lists', () => {
    expect(recordsHeading(0, 0)).toBe('No consent records');
    expect(recordsHeading(1, 1)).toBe('1 consent record');
    expect(recordsHeading(3, 3)).toBe('3 consent records');
    expect(recordsHeading(200, 450)).toBe('Showing the newest 200 of 450 consent records');
  });

  it('shows a revoked record with its reason and who changed it', () => {
    const row = recordRowView(
      { applicationId: 'a1', applicantName: 'Maria Santos', type: 'data_processing', status: 'revoked', termsVersion: 'v3.2', channel: 'staff', changedAt: '2026-11-29T02:00:00.000Z', changedBy: 'Paolo Tan', reason: 'withdrew' },
      when,
    );
    expect(row).toMatchObject({ label: 'Data processing', status: 'Revoked', tone: 'danger', reason: 'withdrew' });
    expect(row.detail).toBe('terms v3.2, via staff, revoked at 2026-11-29 by Paolo Tan');
  });
});

describe('who is offered the consent records list (AC-S10B-29)', () => {
  it('is Compliance only', () => {
    for (const role of ['loan_officer', 'approver', 'loan_ops', 'loan_ops_supervisor', 'demo_operator'] as const) expect(canSeeConsentRecords(role)).toBe(false);
    expect(canSeeConsentRecords('compliance')).toBe(true);
  });
});

describe('the F1 summary and the revoke effect (AC-S10B-24, 25)', () => {
  const granted = { action: 'granted' as const, termsVersion: 'v3.2', channel: 'staff', actorName: 'Paolo Tan', at: '0000-01-01T00:00:00.000Z', reason: null };
  it('keeps the F1 summary while nothing changed, and drops it once any consent was changed', () => {
    const fresh = [view({ trail: [granted] }), view({ type: 'terms', trail: [granted] }), view({ type: 'marketing', status: 'not_given', trail: [] })];
    expect(consentsChanged({ consents: fresh })).toBe(false);
    expect(consentsChanged({ consents: [view({ trail: [granted, { ...granted, action: 'revoked' as const, reason: 'x y z' }] })] })).toBe(true);
    expect(consentsChanged({ consents: [view({ type: 'marketing', trail: [granted] })] })).toBe(true);
  });

  it('names what revoking credit check or data processing blocks, and nothing for the optional types', () => {
    for (const t of ['credit_check', 'data_processing'] as const) {
      const text = revokeEffect(t)!;
      for (const w of ['recommend', 'approve a referral', 'accept the offer', 'prepare a booking', 'approve a booking', 'retry a booking']) expect(text).toContain(w);
    }
    expect(revokeEffect('marketing')).toBeNull();
    expect(revokeEffect('data_sharing')).toBeNull();
    expect(revokeEffect('terms')).toBeNull();
  });
});
