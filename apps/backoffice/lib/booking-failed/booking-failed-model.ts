import type { ApplicationDto, BookingFailedRowDto, Role } from '@whitebank/core/shared';
import { can } from '@whitebank/core/shared';

/** What the Booking failed screens say and decide, as pure functions: tested without rendering. The components format money and dates. */

const FALLBACK_REASON = 'The core did not confirm the booking.';

/** The failure reason as the API stored it, in words; an empty reason gets a plain fallback. Never an error class name. */
export function failureReasonWords(reason: string | null | undefined): string {
  const text = (reason ?? '').trim();
  return text === '' ? FALLBACK_REASON : text;
}

const MINUTE = 60_000;

/** "just now", "12 min ago", "3 h ago" or "2 days ago"; `now` is a parameter so the function is pure. */
export function agoText(fromIso: string, now: Date): string {
  const minutes = Math.floor((now.getTime() - new Date(fromIso).getTime()) / MINUTE);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.floor(hours / 24);
  return `${days} ${days === 1 ? 'day' : 'days'} ago`;
}

/** "3 attempts, last 12 min ago". */
export function attemptsText(attempts: number, lastFailedAtIso: string | null, now: Date): string {
  const count = `${attempts} ${attempts === 1 ? 'attempt' : 'attempts'}`;
  return lastFailedAtIso ? `${count}, last ${agoText(lastFailedAtIso, now)}` : count;
}

export interface FailedRowView {
  applicationId: string;
  applicantName: string;
  reason: string;
  attempts: string;
  keyRef: string;
}

export function failedRowView(row: BookingFailedRowDto, now: Date): FailedRowView {
  return {
    applicationId: row.applicationId,
    applicantName: row.applicantName,
    reason: failureReasonWords(row.lastFailureReason),
    attempts: attemptsText(row.attempts, row.lastFailedAt || null, now),
    keyRef: row.idempotencyKeyRef,
  };
}

export function queueHeading(count: number): string {
  return count === 0 ? 'No bookings need attention' : `${count} ${count === 1 ? 'booking needs' : 'bookings need'} attention`;
}

/** Only loan ops may retry, and only a Booking failed application (the API enforces both; this only hides the button). */
export function canRetry(role: Role, app: Pick<ApplicationDto, 'status'>): boolean {
  return can(role, 'retry_booking') && app.status === 'Booking failed';
}

/** What the panel says to a role that cannot retry. */
export function retryUnavailableNote(role: Role): string | null {
  return can(role, 'retry_booking') ? null : 'Only loan operations can retry a booking.';
}

export interface RetryConfirmation {
  title: string;
  lines: string[];
  confirmLabel: string;
}

/** The confirmation repeats who, how much and what cannot go wrong twice. The amount is already formatted by the caller. */
export function retryConfirmation(applicantName: string, amountText: string, tenorMonths: number, keyRef: string): RetryConfirmation {
  return {
    title: 'Retry this booking?',
    lines: [
      `${applicantName}: ${amountText} over ${tenorMonths} months.`,
      `Key reference ${keyRef}. The supervisor's approval already stands, and the loan is booked once.`,
    ],
    confirmLabel: 'Retry booking',
  };
}
