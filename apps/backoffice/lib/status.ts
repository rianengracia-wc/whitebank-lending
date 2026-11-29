export type Tone = 'neutral' | 'info' | 'success' | 'warning' | 'danger';

const STATUS_TONE: Record<string, Tone> = {
  Submitted: 'neutral',
  'Auto-approved': 'info',
  'Offer accepted': 'info',
  Referred: 'warning',
  'Pending booking approval': 'warning',
  Booked: 'success',
  'Booking failed': 'danger',
  Declined: 'danger',
  // S5a document rows (a different set of words from the case statuses; no word is shared).
  Missing: 'warning',
  Received: 'info',
  Verified: 'success',
  Rejected: 'danger',
};

/** The tone a status is shown in; an unknown status is neutral. */
export function statusTone(status: string): Tone {
  return STATUS_TONE[status] ?? 'neutral';
}