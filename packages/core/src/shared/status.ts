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
] as const;
export type ApplicationStatus = (typeof APPLICATION_STATUSES)[number];

/** An application is open until it is Declined or Booked (assumption A13); Booking failed stays open until a retry books it. Escalated stays open: a higher authority acts in a later slice (A33). */
export const CLOSED_STATUSES: readonly ApplicationStatus[] = ['Declined', 'Booked'];
export function isOpen(status: ApplicationStatus): boolean {
  return !CLOSED_STATUSES.includes(status);
}

/** Loan ops and the supervisor only see cases from here on (assumption A28). */
export const ACCEPTED_OR_LATER: readonly ApplicationStatus[] = ['Offer accepted', 'Pending booking approval', 'Booked', 'Booking failed'];

export const CONSENT_TYPES = ['credit_check', 'data_processing', 'terms'] as const;
export type ConsentType = (typeof CONSENT_TYPES)[number];
