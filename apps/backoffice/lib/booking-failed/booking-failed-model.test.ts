import { describe, expect, it } from 'vitest';
import { ROLES } from '@whitebank/core/shared';
import { agoText, attemptsText, canRetry, failedRowView, failureReasonWords, queueHeading, retryConfirmation, retryUnavailableNote } from './booking-failed-model';

const now = new Date('2026-11-29T10:00:00Z');

describe('booking failed model', () => {
  it('AC-S3-33 the reason is words, with a fallback for an empty one', () => {
    expect(failureReasonWords('The core did not answer in time')).toBe('The core did not answer in time');
    expect(failureReasonWords('  ')).toBe('The core did not confirm the booking.');
    expect(failureReasonWords(null)).toBe('The core did not confirm the booking.');
  });

  it('AC-S3-33 says how long ago and how many attempts', () => {
    expect(agoText('2026-11-29T09:59:40Z', now)).toBe('just now');
    expect(agoText('2026-11-29T09:48:00Z', now)).toBe('12 min ago');
    expect(agoText('2026-11-29T07:00:00Z', now)).toBe('3 h ago');
    expect(agoText('2026-11-27T10:00:00Z', now)).toBe('2 days ago');
    expect(attemptsText(3, '2026-11-29T09:48:00Z', now)).toBe('3 attempts, last 12 min ago');
    expect(attemptsText(1, null, now)).toBe('1 attempt');
  });

  it('AC-S3-33 a queue row reads as one view', () => {
    const v = failedRowView({ applicationId: 'a1', applicantName: 'Maria Santos', amount: '150000.00', tenorMonths: 24, lastFailedAt: '2026-11-29T09:48:00Z', attempts: 3, lastFailureReason: '', idempotencyKeyRef: 'k-1' }, now);
    expect(v).toEqual({ applicationId: 'a1', applicantName: 'Maria Santos', reason: 'The core did not confirm the booking.', attempts: '3 attempts, last 12 min ago', keyRef: 'k-1' });
    expect(queueHeading(0)).toBe('No bookings need attention');
    expect(queueHeading(1)).toBe('1 booking needs attention');
    expect(queueHeading(2)).toBe('2 bookings need attention');
  });

  it('AC-S3-21 only loan ops sees Retry, and only on a Booking failed case (the API enforces it too)', () => {
    for (const role of ROLES) {
      expect(canRetry(role, { status: 'Booking failed' })).toBe(role === 'loan_ops');
      expect(canRetry(role, { status: 'Booked' })).toBe(false);
    }
    expect(retryUnavailableNote('loan_ops_supervisor')).toBe('Only loan operations can retry a booking.');
    expect(retryUnavailableNote('loan_ops')).toBeNull();
  });

  it('the confirmation repeats who, how much and the key', () => {
    const c = retryConfirmation('Maria Santos', 'PHP 150,000.00', 24, 'k-1');
    expect(c.title).toBe('Retry this booking?');
    expect(c.lines.join(' ')).toContain('Maria Santos: PHP 150,000.00 over 24 months');
    expect(c.lines.join(' ')).toContain('k-1');
  });
});
