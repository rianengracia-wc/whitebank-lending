import { describe, expect, it } from 'vitest';
import { application } from '../../test-support';
import type { HolidayCalendarDto } from '@whitebank/core/shared';
import { approverCaseState, businessElapsedText, elapsedText, referredText, isAboveLimit, offerState, slaInfo, termsChange, triggerSentence, triggerWords } from './referral-model';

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

const calendar: HolidayCalendarDto = {
  version: 1, timeZone: 'Asia/Manila', simulated: true,
  holidays: [{ date: '2026-11-30', name: 'Bonifacio Day', kind: 'regular' }],
};

describe('referral SLA in business time', () => {
  const friday = '2026-11-27T17:00:00+08:00';
  it('AC-HOL-10 counts 16 h from Friday 17:00 to Tuesday 09:00, names the days it skipped and is not "4 days ago"', () => {
    const sla = slaInfo(friday, new Date('2026-12-01T09:00:00+08:00'), calendar)!;
    expect(sla.target).toBe('Target: 1 business day');
    expect(sla.elapsed).toBe('16 h');
    expect(sla.past).toBe(false);
    expect(sla.pastText).toBeUndefined();
    expect(sla.due).toBe('Due Tue 1 Dec, 17:00');
    // A due time at midnight reads as the end of the day before (critique P2).
    expect(slaInfo('2026-12-01T00:00:00+08:00', new Date('2026-12-01T09:00:00+08:00'), calendar)!.due).toBe('Due end of Tue 1 Dec');
    expect(sla.notCounted).toBe('Not counted: Sat 28 Nov, Sun 29 Nov, Mon 30 Nov (Bonifacio Day)');
    expect(sla.label).toBe('Simulated calendar');
    expect(referredText(sla)).not.toContain('ago');
  });

  it('AC-HOL-11 past 24 business hours it says in words that the due time has passed', () => {
    const sla = slaInfo(friday, new Date('2026-12-02T09:00:00+08:00'), calendar)!;
    expect(sla.past).toBe(true);
    expect(sla.pastText).toBe('The due time has passed.');
    expect(sla.elapsed).toBe('1 business day 16 h');
    expect(slaInfo(friday, new Date('2026-12-01T17:00:00+08:00'), calendar)!.past).toBe(false);
  });

  it('AC-HOL-10 words the elapsed business time', () => {
    expect(businessElapsedText(0)).toBe('under 1 h');
    expect(businessElapsedText(3599)).toBe('under 1 h');
    expect(businessElapsedText(16 * 3600)).toBe('16 h');
    expect(businessElapsedText(27 * 3600)).toBe('1 business day 3 h');
    expect(businessElapsedText(48 * 3600)).toBe('2 business days');
  });

  it('AC-HOL-10 a weekday case lists no skipped days', () => {
    const sla = slaInfo('2026-11-24T09:00:00+08:00', new Date('2026-11-24T10:30:00+08:00'), calendar)!;
    expect(sla.elapsed).toBe('1 h');
    expect(sla.notCounted).toBeUndefined();
  });

  it('AC-HOL-13 without a calendar the output is the clock text, unchanged', () => {
    const now = new Date('2026-12-01T09:00:00+08:00');
    expect(slaInfo(friday, now)).toEqual({ target: 'Target: 1 business day', elapsed: '3 days ago', past: true });
    expect(slaInfo(friday, now, null)).toEqual(slaInfo(friday, now));
    expect(referredText(slaInfo(friday, now)!)).toBe('referred 3 days ago');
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
