export const APPLICATION_STATUSES = [
  'Submitted',
  'Auto-approved',
  'Referred',
  'Recommended',
  'Approved',
  'Escalated',
  'Declined',
  'Offer accepted',
  'Pending booking approval',
  'Booked',
  'Booking failed',
  'Withdrawn',
  'Cancelled',
  'Expired',
] as const;
export type ApplicationStatus = (typeof APPLICATION_STATUSES)[number];

/** An application is open until it is Declined, Booked or closed (Withdrawn, Cancelled, Expired); Booking failed stays open until a retry books it. Escalated stays open until a loan officer closes it (A33, A53). */
export const TERMINAL_STATUSES: readonly ApplicationStatus[] = ['Withdrawn', 'Cancelled', 'Expired'];
export const CLOSED_STATUSES: readonly ApplicationStatus[] = ['Declined', 'Booked', ...TERMINAL_STATUSES];
export function isOpen(status: ApplicationStatus): boolean {
  return !CLOSED_STATUSES.includes(status);
}

/** What a loan officer may withdraw or cancel (A53). Submitted and Booking failed are left out on purpose. */
export const WITHDRAWABLE_STATUSES: readonly ApplicationStatus[] = [
  'Auto-approved',
  'Referred',
  'Recommended',
  'Approved',
  'Escalated',
  'Offer accepted',
  'Pending booking approval',
];
export function isWithdrawable(status: ApplicationStatus): boolean {
  return WITHDRAWABLE_STATUSES.includes(status);
}

/** Loan ops and the supervisor only see cases from here on (assumption A28). */
export const ACCEPTED_OR_LATER: readonly ApplicationStatus[] = ['Offer accepted', 'Pending booking approval', 'Booked', 'Booking failed'];

export const CONSENT_TYPES = ['credit_check', 'data_processing', 'terms'] as const;
export type ConsentType = (typeof CONSENT_TYPES)[number];
