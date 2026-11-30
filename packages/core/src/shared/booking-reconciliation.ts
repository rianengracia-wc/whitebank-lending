/** The checks of the booking reconciliation report (LND-BKG-005, A-S6C-2). A case with none of them is consistent. */
export const RECONCILIATION_CHECKS = [
  'BOOKED_NO_ACCOUNT',
  'ACCOUNT_BEFORE_BOOKED',
  'TERMS_MISMATCH',
  'SCHEDULE_MISMATCH',
  'DISBURSEMENT_MISMATCH',
  'BOOKING_REQUEST_MISMATCH',
  'DECISION_MISMATCH',
] as const;
export type ReconciliationCheck = (typeof RECONCILIATION_CHECKS)[number];

/** What the report compares, said in the body and on the screen (A-S6C-1). */
export const RECONCILIATION_BASIS = 'Simulated check of our own stored records (application, decision, booking request, loan account, schedule, disbursement). It is not a comparison with the core.';

/** One disagreement. `expected` and `found` are plain values; money is a decimal string with 2 digits. */
export interface ReconciliationFindingDto {
  code: ReconciliationCheck;
  message: string;
  expected: string;
  found: string;
}

/** One booking case whose records disagree, with every finding it has. The applicant name is what the Booking failed queue shows to the same roles; no key, note or user name. */
export interface ReconciliationCaseDto {
  applicationId: string;
  applicantName: string;
  status: string;
  findings: ReconciliationFindingDto[];
}

export type RetryOutcome = 'still_failed' | 'booked_after_retry' | 'other';

/** One case that ever had a Booking failed entry, with how its retries ended. */
export interface BookingFailedOutcomeDto {
  applicationId: string;
  applicantName: string;
  status: string;
  attempts: number;
  lastFailureReason: string;
  outcome: RetryOutcome;
}

/** `GET /queues/booking-reconciliation`: loan ops and the supervisor, read-only, SIMULATED. */
export interface BookingReconciliationDto {
  simulated: true;
  basis: string;
  generatedAt: string;
  checked: number;
  consistent: number;
  mismatches: ReconciliationCaseDto[];
  failed: {
    total: number;
    stillFailed: number;
    bookedAfterRetry: number;
    rows: BookingFailedOutcomeDto[];
  };
}
