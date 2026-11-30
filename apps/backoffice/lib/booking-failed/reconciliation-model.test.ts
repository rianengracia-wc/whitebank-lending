import { describe, expect, it } from 'vitest';
import { RECONCILIATION_CHECKS } from '@whitebank/core/shared';
import {
  asOfText,
  attemptsLabel,
  countsFigures,
  failedSummarySentence,
  findingSentence,
  hasNoDifferences,
  hasNoFailedBookings,
  outcomeBadge,
  retryOutcomeLabel,
} from './reconciliation-model';

const money = (v: string) => `PHP ${v}`;

describe('reconciliation model', () => {
  it('AC-S6C-16 AC-S6C-09 the API sentence leads, so two findings of one code read differently', () => {
    const a = findingSentence({ code: 'SCHEDULE_MISMATCH', message: 'The balance after the last instalment is not zero.', expected: '0.00', found: '5.00' }, money);
    const b = findingSentence({ code: 'SCHEDULE_MISMATCH', message: 'The schedule has a different number of rows than the tenor.', expected: '24 rows', found: '23 rows' }, money);
    expect(a).toBe('The balance after the last instalment is not zero: expected PHP 0.00, found PHP 5.00.');
    expect(b).toBe('The schedule has a different number of rows than the tenor: expected 24 rows, found 23 rows.');
  });

  it('AC-S6C-16 words every check code when the API sends no sentence, and shows expected and found', () => {
    for (const code of RECONCILIATION_CHECKS) {
      const s = findingSentence({ code, message: '', expected: 'a', found: 'b' }, money); // empty message: the fixed words by code
      expect(s).toMatch(/: expected a, found b\.$/);
      expect(s).not.toContain(code);
      expect(s.startsWith('m')).toBe(false);
    }
  });

  it('AC-S6C-16 formats money-shaped values through the formatter and leaves other values as sent', () => {
    expect(findingSentence({ code: 'DISBURSEMENT_MISMATCH', message: '', expected: '150000.00', found: '149999.99' }, money)).toBe(
      'The disbursement does not match the booking: expected PHP 150000.00, found PHP 149999.99.',
    );
    expect(findingSentence({ code: 'TERMS_MISMATCH', message: '', expected: '24 months', found: '36 months' }, money)).toContain('expected 24 months, found 36 months.');
  });

  it('AC-S6C-16 falls back to the API message for an unknown code', () => {
    const f = { code: 'NEW_CHECK', message: 'Something new', expected: 'x', found: 'y' } as never;
    expect(findingSentence(f, money)).toBe('Something new: expected x, found y.');
  });

  it('AC-S6C-16 gives the three counts, with the difference count in the problem tone only above zero', () => {
    const one = { checked: 5, consistent: 4, mismatches: [{ applicationId: 'a', applicantName: 'n', status: 'Booked', findings: [] }] };
    expect(countsFigures(one)).toEqual([
      { label: 'Checked', value: 5, tone: 'neutral' },
      { label: 'Consistent', value: 4, tone: 'neutral' },
      { label: 'With differences', value: 1, tone: 'danger' },
    ]);
    expect(countsFigures({ checked: 0, consistent: 0, mismatches: [] }).map((f) => f.tone)).toEqual(['neutral', 'neutral', 'neutral']);
  });

  it('AC-S6C-16 words the as-of time through the tenant formatter', () => {
    expect(asOfText('2026-11-30T07:05:00.000Z', (iso) => `<${iso}>`)).toBe('As of <2026-11-30T07:05:00.000Z>');
  });

  it('AC-S6C-16 shows the retry outcome as a badge in the tone of the status it stands for', () => {
    expect(outcomeBadge({ outcome: 'still_failed', status: 'Booking failed' })).toEqual({ status: 'Booking failed', label: 'Still failed' });
    expect(outcomeBadge({ outcome: 'booked_after_retry', status: 'Booked' })).toEqual({ status: 'Booked', label: 'Booked after retry' });
    expect(outcomeBadge({ outcome: 'other', status: 'Cancelled' })).toEqual({ status: 'Cancelled', label: 'Now Cancelled' });
  });

  it('AC-S6C-16 labels the retry outcome and names any other status', () => {
    expect(retryOutcomeLabel({ outcome: 'booked_after_retry', status: 'Booked' })).toBe('Booked after retry');
    expect(retryOutcomeLabel({ outcome: 'still_failed', status: 'Booking failed' })).toBe('Still failed');
    expect(retryOutcomeLabel({ outcome: 'other', status: 'Cancelled' })).toBe('Now Cancelled');
  });

  it('AC-S6C-16 detects the empty report and the empty failed list', () => {
    expect(hasNoDifferences({ mismatches: [] })).toBe(true);
    expect(hasNoDifferences({ mismatches: [{ applicationId: 'a', applicantName: 'n', status: 's', findings: [] }] })).toBe(false);
    expect(hasNoFailedBookings({ failed: { total: 0, stillFailed: 0, bookedAfterRetry: 0, rows: [] } })).toBe(true);
  });

  it('AC-S6C-16 words the failed summary and attempts', () => {
    expect(failedSummarySentence({ total: 3, stillFailed: 2, bookedAfterRetry: 1, rows: [] })).toBe('3 cases had a failed booking: 1 booked after retry, 2 still failed');
    expect(failedSummarySentence({ total: 1, stillFailed: 1, bookedAfterRetry: 0, rows: [] })).toBe('1 case had a failed booking: 0 booked after retry, 1 still failed');
    expect(attemptsLabel(1)).toBe('1 attempt');
    expect(attemptsLabel(3)).toBe('3 attempts');
  });
});
