import { describe, expect, it } from 'vitest';
import { application } from '../../test-support';
import { approverCaseState, elapsedText, isAboveLimit, offerState, slaInfo, termsChange, triggerSentence, triggerWords } from './referral-model';

const rec = (over: object = {}) => ({
  id: 'r1', applicationId: 'app-1', decisionRecordId: 'd1', decision: 'counter_offer' as const, amount: '120000.00', tenorMonths: 36,
  reasonCode: 'OV_MITIGATING_FACTORS', rationale: 'Stable income', authorId: 'paolo', authorName: 'Paolo Tan', createdAt: '2026-11-28T01:00:00.000Z', ...over,
});

describe('trigger wording', () => {
  it('AC-F2-06 names the primary trigger and joins every trigger in one sentence', () => {
    const referral = {
      primaryTrigger: 'RF_THIN_FILE', referredAt: null,
      triggers: [
        { code: 'RF_THIN_FILE', staffText: 'x', borrowerText: 'y' },
        { code: 'RF_AMOUNT_ABOVE_LIMIT', staffText: 'x', borrowerText: 'y' },
      ],
    };
    expect(triggerWords('RF_THIN_FILE')).toBe('Thin credit file');
    expect(triggerSentence(referral)).toBe('Referred because the credit file is thin and the amount is above the automatic limit');
    expect(triggerSentence({ ...referral, triggers: [referral.triggers[0]] })).toBe('Referred because the credit file is thin');
    expect(triggerSentence(null)).toBe('Referred for review');
  });
});

describe('SLA (informational)', () => {
  const at = '2026-11-28T00:00:00.000Z';
  it('AC-F2-22 shows the target and the elapsed time and flags once past, never blocking', () => {
    expect(slaInfo(at, new Date('2026-11-28T03:30:00Z'))).toEqual({ target: 'Target: 1 business day', elapsed: '3 h ago', past: false });
    expect(slaInfo(at, new Date('2026-11-30T01:00:00Z'))).toEqual({ target: 'Target: 1 business day', elapsed: '2 days ago', past: true });
    expect(slaInfo(null, new Date())).toBeNull();
    expect(elapsedText(at, new Date('2026-11-28T00:20:00Z'))).toBe('just now');
  });
});

describe('authority and terms', () => {
  it('AC-F2-13 compares an amount with a limit exactly, at the boundary', () => {
    expect(isAboveLimit('1000000.00', '1000000.00')).toBe(false);
    expect(isAboveLimit('1000000.01', '1000000.00')).toBe(true);
    expect(isAboveLimit('1', null)).toBe(false);
  });

  it('AC-F2-12 marks what changed between the request and the counter-offer', () => {
    const request = { amount: '200000.00', tenorMonths: 36, annualRate: '0.1200' };
    expect(termsChange(request, { amount: '120000.00', tenorMonths: 36, annualRate: '0.1200' })).toEqual({ amount: 'lower', tenor: 'same', rate: 'same' });
    expect(termsChange(request, { amount: '200000.00', tenorMonths: 24, annualRate: '0.1300' })).toEqual({ amount: 'same', tenor: 'shorter', rate: 'changed' });
  });
});

describe('approverCaseState', () => {
  const recommended = (over: object = {}) => application({ status: 'Recommended', amount: '200000.00', recommendation: rec(), authorityLimit: '1000000.00', ...over });

  it('AC-F2-12 lets the approver decide a recommended case within her limit', () => {
    expect(approverCaseState(recommended(), 'rina')).toEqual({ kind: 'decide', aboveLimit: false });
  });

  it('AC-F2-13 warns when the recommended amount is above her limit', () => {
    expect(approverCaseState(recommended({ recommendation: rec({ amount: '1000000.01' }) }), 'rina')).toEqual({ kind: 'decide', aboveLimit: true });
  });

  it('AC-F2-13 shows an escalated case as escalated, with no action', () => {
    expect(approverCaseState(recommended({ status: 'Escalated' }), 'rina')).toEqual({ kind: 'escalated' });
  });

  it('AC-F2-15 blocks her own recommendation and a case without one, and AC-F2-16 a user without a limit', () => {
    expect(approverCaseState(recommended({ recommendation: rec({ authorId: 'rina' }) }), 'rina').kind).toBe('blocked');
    expect(approverCaseState(application({ status: 'Referred' }), 'rina').kind).toBe('blocked');
    expect(approverCaseState(recommended({ authorityLimit: null }), 'rina').kind).toBe('blocked');
  });
});

describe('offerState', () => {
  it('AC-F2-18 gives a reason before approval and the accept action after it', () => {
    expect(offerState(application({ status: 'Recommended' }), true)).toMatchObject({ kind: 'waiting' });
    expect(offerState(application({ status: 'Approved' }), true)).toEqual({ kind: 'accept' });
    expect(offerState(application({ status: 'Approved' }), false)).toEqual({ kind: 'none' });
    expect(offerState(application({ status: 'Offer accepted', offerAcceptedAt: '2026-11-28T02:00:00Z' }), true)).toEqual({ kind: 'accepted' });
  });
});
describe('wave 4 additions', () => {
  it('AC-F2-06 names rules in staff words and a bureau file type', async () => {
    const m = await import('./referral-model');
    expect(m.ruleWords('debt_to_income')).toBe('Debt-to-income ratio');
    expect(m.ruleWords('other')).toBe('other');
    expect(m.BUREAU_FILE_WORDS.thin).toBe('Thin file');
  });
  it('AC-F2-18 says whether an offer differs from the request', async () => {
    const m = await import('./referral-model');
    const req = { amount: '200000.00', tenorMonths: 36, annualRate: '12.00' };
    expect(m.termsDiffer(m.termsChange(req, req))).toBe(false);
    expect(m.termsDiffer(m.termsChange(req, { ...req, amount: '120000.00' }))).toBe(true);
  });
});

describe('outage triggers in words (AC-S3-01, AC-S3-09)', () => {
  it('names the unavailable triggers and puts the bureau one first in the sentence', () => {
    expect(triggerWords('RF_BUREAU_UNAVAILABLE')).toBe('Credit bureau unavailable');
    expect(triggerWords('RF_KYC_UNAVAILABLE')).toBe('KYC/AML screening unavailable');
    const sentence = triggerSentence({
      primaryTrigger: 'RF_BUREAU_UNAVAILABLE',
      referredAt: null,
      triggers: [
        { code: 'RF_BUREAU_UNAVAILABLE', staffText: 'x', borrowerText: 'y' },
        { code: 'RF_AMOUNT_ABOVE_LIMIT', staffText: 'x', borrowerText: 'y' },
      ],
    });
    expect(sentence).toBe('Referred because the credit bureau could not be reached, so there is no score and the amount is above the automatic limit');
  });
});

describe('AC-S5B-17 income mismatch trigger', () => {
  it('is named in the queue and in the sentence', () => {
    const referral = { primaryTrigger: 'RF_INCOME_MISMATCH', referredAt: null, triggers: [{ code: 'RF_INCOME_MISMATCH', staffText: 'x', borrowerText: 'y' }] };
    expect(triggerWords('RF_INCOME_MISMATCH')).toBe('Income does not match the payslip');
    expect(triggerSentence(referral)).toBe('Referred because the income does not match the payslip');
  });
});
