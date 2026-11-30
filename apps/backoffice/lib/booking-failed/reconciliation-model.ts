import type { BookingFailedOutcomeDto, BookingReconciliationDto, ReconciliationCaseDto, ReconciliationFindingDto } from '@whitebank/core/shared';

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

/** "5 checked, 4 consistent, 1 with differences". */
export function countsSentence(r: Pick<BookingReconciliationDto, 'checked' | 'consistent' | 'mismatches'>): string {
  return `${r.checked} checked, ${r.consistent} consistent, ${r.mismatches.length} with differences`;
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

/** The accessible name of a difference row: "Case ab12cd34, 2 differences". */
export function mismatchRowName(c: Pick<ReconciliationCaseDto, 'applicationId' | 'findings'>): string {
  const n = c.findings.length;
  return `Case ${c.applicationId.slice(0, 8)}, ${n} ${n === 1 ? 'difference' : 'differences'}`;
}

export function failedRowName(r: Pick<BookingFailedOutcomeDto, 'applicationId' | 'outcome' | 'status'>): string {
  return `Case ${r.applicationId.slice(0, 8)}, ${retryOutcomeLabel(r)}`;
}
