/** Collections core (S8a): codes, configuration and DTOs shared by the API and the backoffice. Everything here is SIMULATED data (LND-IH-007). */

/** A bucket label such as "31-60"; the labels follow the configured bounds. */
export type BucketLabel = string;

/** Labels for bounds [30, 60, 90]: 1-30, 31-60, 61-90, 90+. */
export function bucketLabels(bounds: readonly [number, number, number]): BucketLabel[] {
  const [a, b, c] = bounds;
  return [`1-${a}`, `${a + 1}-${b}`, `${b + 1}-${c}`, `${c}+`];
}

/** The bucket of a loan by its days past due (the bound itself belongs to the lower bucket). */
export function bucketFor(bounds: readonly [number, number, number], daysPastDue: number): BucketLabel {
  const labels = bucketLabels(bounds);
  const i = bounds.findIndex((b) => daysPastDue <= b);
  return labels[i === -1 ? 3 : i];
}

export const CONTACT_CHANNELS = ['call', 'sms', 'email', 'field_visit'] as const;
export type ContactChannel = (typeof CONTACT_CHANNELS)[number];

export const CONTACT_OUTCOMES = ['no_answer', 'wrong_number', 'reached', 'promise_to_pay', 'refused_to_pay'] as const;
export type ContactOutcome = (typeof CONTACT_OUTCOMES)[number];

export const CHANNEL_LABELS: Record<ContactChannel, string> = { call: 'Call', sms: 'SMS', email: 'Email', field_visit: 'Field visit' };
export const OUTCOME_LABELS: Record<ContactOutcome, string> = {
  no_answer: 'No answer',
  wrong_number: 'Wrong number',
  reached: 'Reached',
  promise_to_pay: 'Promise to pay',
  refused_to_pay: 'Refused to pay',
};

export const NOTE_MAX = 1000;

/** The seeded, versioned collections configuration (design D9). Stored as JSON, never edited; a new version is a new row. */
export interface CollectionsConfig {
  version: string;
  /** Upper bound in days of the first three buckets, ascending: [30, 60, 90] gives 1-30, 31-60, 61-90 and 90+. */
  bucketBounds: [number, number, number];
  contactRules: {
    /** Hour of the day in the tenant time zone: contacts are allowed from startHour up to, not including, endHour. */
    startHour: number;
    endHour: number;
    maxPerDay: number;
    maxPerWindow: number;
    windowDays: number;
  };
  promise: { maxDaysAhead: number };
}

export type CaseStatus = 'open' | 'cured';
export type PromiseStatus = 'open' | 'kept' | 'broken';

export type CollectionProblemCode = 'CONTACT_OUTSIDE_HOURS' | 'CONTACT_FREQUENCY_LIMIT' | 'PROMISE_ALREADY_OPEN' | 'CASE_CURED' | 'FEED_UNAVAILABLE' | 'INSTALLMENT_ALREADY_MISSED';

export interface BucketSummaryDto {
  bucket: BucketLabel;
  cases: number;
  overdueTotal: string;
}

export interface CollectionsOverviewDto {
  simulated: true;
  buckets: BucketSummaryDto[];
}

/** An installment the simulated core holds as missed (S8b). */
export interface MissedInstallmentDto {
  number: number;
  dueDate: string;
  amount: string;
}

export interface CollectionCaseRowDto {
  id: string;
  accountNumber: string;
  borrowerName: string;
  daysPastDue: number;
  bucket: BucketLabel;
  overdueAmount: string;
  outstandingBalance: string;
  openPromise: { amount: string; dueDate: string } | null;
  /** `seed` for the seeded loans, `booked` for a loan booked through F1 or F2. */
  source: string;
  /** The booked application; null for a seeded loan. */
  applicationId: string | null;
  /** Empty for a seeded loan. */
  missedInstallments: MissedInstallmentDto[];
  simulated: true;
}

export interface CollectionQueueDto {
  simulated: true;
  items: CollectionCaseRowDto[];
}

export interface ContactDto {
  id: string;
  channel: ContactChannel;
  outcome: ContactOutcome;
  note: string | null;
  collectorName: string;
  occurredAt: string;
  configVersion: string;
}

export interface PromiseDto {
  id: string;
  contactId: string;
  amount: string;
  dueDate: string;
  status: PromiseStatus;
  resolvedAt: string | null;
}

export interface CaseHistoryDto {
  id: string;
  kind: string;
  actorType: 'user' | 'system';
  actorName: string;
  detail: unknown;
  occurredAt: string;
  simulated: true;
}

/** The permitted contact hours of the configuration in force, so a screen can say them before anyone fills a form. */
export interface ContactWindowDto {
  /** HH:MM in the tenant time zone. */
  start: string;
  end: string;
  timeZone: string;
}

export interface CollectionCaseDetailDto extends Omit<CollectionCaseRowDto, 'openPromise'> {
  status: CaseStatus;
  contactWindow: ContactWindowDto;
  source: string;
  configVersion: string;
  lastFeedDate: string;
  contacts: ContactDto[];
  promises: PromiseDto[];
  history: CaseHistoryDto[];
}

export interface FeedLoadResultDto {
  simulated: true;
  asOf: string;
  opened: number;
  refreshed: number;
  cured: number;
  promisesKept: number;
  promisesBroken: number;
}

export interface LogContactBody {
  channel?: unknown;
  outcome?: unknown;
  note?: unknown;
  promiseAmount?: unknown;
  promiseDate?: unknown;
}

/** S8b: the demo operator marks an installment of a booked loan missed. `daysPastDue` defaults to 1. */
export interface MarkMissedInstallmentBody {
  installment?: unknown;
  daysPastDue?: unknown;
}

export interface MarkedInstallmentDto {
  simulated: true;
  accountNumber: string;
  installment: number;
  daysPastDue: number;
  /** ISO date: the tenant's today minus daysPastDue. */
  dueDate: string;
  /** The core schedule's instalment for that number. */
  amount: string;
}

export interface BookedLoanDto {
  simulated: true;
  accountNumber: string;
  applicationId: string;
  borrowerName: string;
  tenorMonths: number;
  /** Installment numbers marked missed, ascending. */
  missedInstallments: number[];
}

export interface BookedLoanListDto {
  simulated: true;
  items: BookedLoanDto[];
}
