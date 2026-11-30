import type { BookingFailedOutcomeDto, BookingReconciliationDto, ReconciliationFindingDto } from '@whitebank/core/shared';

/** What the Reconciliation section says, as pure functions: tested without rendering. The component formats nothing itself. */

const FINDING_WORDS: Record<string, string> = {
  BOOKED_NO_ACCOUNT: 'The case is booked but has no loan account',
  ACCOUNT_BEFORE_BOOKED: 'A loan account exists but the case is not booked',
  TERMS_MISMATCH: 'The loan terms do not match the offer',
  SCHEDULE_MISMATCH: 'The repayment schedule does not match the loan',
  DISBURSEMENT_MISMATCH: 'The disbursement does not match the booking',
  BOOKING_REQUEST_MISMATCH: 'The booking request does not match the case',
  DECISION_MISMATCH: 'The decision does not match the case status',
};

const MONEY = /^-?\d+\.\d{2}$/;

/** "The disbursement ...: expected PHP 1.00, found PHP 2.00." A value shaped like a money string goes through `money`; nothing is computed. */
export function findingSentence(f: ReconciliationFindingDto, money: (v: string) => string): string {
  const show = (v: string) => (MONEY.test(v) ? money(v) : v);
  // The API's own sentence says which part disagrees (two findings of one code differ); the fixed words are the fallback.
  const lead = f.message.trim() ? f.message.trim().replace(/\.$/, '') : (FINDING_WORDS[f.code] ?? f.code);
  return `${lead}: expected ${show(f.expected)}, found ${show(f.found)}.`;
}

/** The three counts of the report. The difference count is in the problem tone only when it is above zero. */
export function countsFigures(r: Pick<BookingReconciliationDto, 'checked' | 'consistent' | 'mismatches'>): { label: string; value: number; tone: 'neutral' | 'danger' }[] {
  return [
    { label: 'Checked', value: r.checked, tone: 'neutral' },
    { label: 'Consistent', value: r.consistent, tone: 'neutral' },
    { label: 'With differences', value: r.mismatches.length, tone: r.mismatches.length > 0 ? 'danger' : 'neutral' },
  ];
}

/** "As of 30 Nov 2026, 3:05 pm", through the tenant's date formatter. */
export function asOfText(iso: string, dateTime: (iso: string) => string): string {
  return `As of ${dateTime(iso)}`;
}

/** True when no case has a difference (also when there is no booking case at all). */
export function hasNoDifferences(r: Pick<BookingReconciliationDto, 'mismatches'>): boolean {
  return r.mismatches.length === 0;
}

/** True when there is no failed-booking row to summarise. */
export function hasNoFailedBookings(r: Pick<BookingReconciliationDto, 'failed'>): boolean {
  return r.failed.rows.length === 0;
}

export function retryOutcomeLabel(row: Pick<BookingFailedOutcomeDto, 'outcome' | 'status'>): string {
  if (row.outcome === 'booked_after_retry') return 'Booked after retry';
  if (row.outcome === 'still_failed') return 'Still failed';
  return `Now ${row.status}`;
}

/** "3 cases had a failed booking: 1 booked after retry, 2 still failed". */
export function failedSummarySentence(f: BookingReconciliationDto['failed']): string {
  const cases = `${f.total} ${f.total === 1 ? 'case' : 'cases'} had a failed booking`;
  return f.total === 0 ? cases : `${cases}: ${f.bookedAfterRetry} booked after retry, ${f.stillFailed} still failed`;
}

export function attemptsLabel(n: number): string {
  return `${n} ${n === 1 ? 'attempt' : 'attempts'}`;
}

/** The outcome as a badge: the status it stands for gives the tone, the label says what happened. */
export function outcomeBadge(row: Pick<BookingFailedOutcomeDto, 'outcome' | 'status'>): { status: string; label: string } {
  if (row.outcome === 'still_failed') return { status: 'Booking failed', label: retryOutcomeLabel(row) };
  if (row.outcome === 'booked_after_retry') return { status: 'Booked', label: retryOutcomeLabel(row) };
  return { status: row.status, label: retryOutcomeLabel(row) };
}
