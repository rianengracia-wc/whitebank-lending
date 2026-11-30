import {
  CONTACT_CHANNELS,
  CASE_ROLES,
  CONTACT_OUTCOMES,
  NOTE_MAX,
  compareMoney,
  isMoneyString,
  type CaseHistoryDto,
  type LogContactBody,
  type MissedInstallmentDto,
  type Role,
} from '@whitebank/core/shared';
import { ApiError } from './api';

/** What the collector sees about simulated data, on every collections screen (LND-IH-007). */
export const SIMULATED_NOTE = 'Simulated: the feed, the loans and every figure here are simulated.';

/** The contact hours in words, shown on the form before anything is typed (the API stays the guard). */
export const windowNote = (w: { start: string; end: string; timeZone: string }): string => `Contacts are allowed from ${w.start} to ${w.end} (${w.timeZone}).`;

export const queueHeading = (n: number): string => `${n} open ${n === 1 ? 'case' : 'cases'}`;

export interface ContactFormValues {
  channel: string;
  outcome: string;
  note: string;
  promiseAmount: string;
  promiseDate: string;
}

export const EMPTY_CONTACT_FORM: ContactFormValues = { channel: '', outcome: '', note: '', promiseAmount: '', promiseDate: '' };

export type ContactFormErrors = Partial<Record<keyof ContactFormValues, string>>;

const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Mirrors the API's shape checks so a mistake shows before the call; the API stays the authority, including the contact rules. */
export function validateContactForm(v: ContactFormValues): ContactFormErrors {
  const errors: ContactFormErrors = {};
  if (!(CONTACT_CHANNELS as readonly string[]).includes(v.channel)) errors.channel = 'Choose how you contacted the borrower.';
  if (!(CONTACT_OUTCOMES as readonly string[]).includes(v.outcome)) errors.outcome = 'Choose the outcome of the contact.';
  if (v.note.length > NOTE_MAX) errors.note = `The note can have at most ${NOTE_MAX} characters.`;
  if (v.outcome === 'promise_to_pay') {
    if (!isMoneyString(v.promiseAmount) || compareMoney(v.promiseAmount, '0.00') <= 0) errors.promiseAmount = 'Enter the promised amount, above zero, for example 5000.00.';
    if (!DATE.test(v.promiseDate)) errors.promiseDate = 'Choose the date the borrower promised to pay.';
  }
  return errors;
}

/** The request body: promise fields only for the promise outcome, an empty note left out. */
export function toContactBody(v: ContactFormValues): LogContactBody {
  const body: LogContactBody = { channel: v.channel, outcome: v.outcome };
  if (v.note.trim() !== '') body.note = v.note;
  if (v.outcome === 'promise_to_pay') {
    body.promiseAmount = v.promiseAmount;
    body.promiseDate = v.promiseDate;
  }
  return body;
}

/** The refusal in words: the API's own text for the contact rules and conflicts, a plain line for a role the API refuses. */
export function contactErrorMessage(error: unknown): string {
  if (!(error instanceof ApiError)) return 'Something went wrong. Try again.';
  if (error.status === 403) return 'Only the Collections team can work collection cases.';
  // A 422 on fields (a promise above the balance, a date outside the window) says why in its field messages.
  const reasons = Object.values(error.fieldErrors);
  return error.status === 422 && reasons.length > 0 ? reasons.join(' ') : error.message;
}

/** The same wording for a screen that could not load: a 403 says who may open it. */
export function loadErrorMessage(error: unknown): string {
  return contactErrorMessage(error);
}

export const isNotAllowed = (error: unknown): boolean => error instanceof ApiError && error.status === 403;

const HISTORY_WORDS: Record<string, string> = {
  opened: 'Case opened from the feed',
  reopened: 'Loan back in the feed, case reopened',
  contact: 'Contact logged',
  promise_recorded: 'Promise to pay recorded',
  promise_kept: 'Promise kept: the loan left the feed',
  promise_broken: 'Promise broken: the date passed and the loan is still overdue',
  cured: 'Case cured: the loan left the feed',
};

export function historyWords(h: Pick<CaseHistoryDto, 'kind'> & Partial<Pick<CaseHistoryDto, 'detail'>>): string {
  const detail = (h.detail ?? {}) as { source?: string; installment?: number };
  if (h.kind === 'opened' && detail.source === 'booked') return 'Case opened from the feed (booked loan)';
  if (h.kind === 'installment_missed') return `Installment${typeof detail.installment === 'number' ? ` ${detail.installment}` : ''} marked missed by the demo operator`;
  return HISTORY_WORDS[h.kind] ?? h.kind;
}

export const sourceLabel = (source: string): string => (source === 'booked' ? 'Booked loan' : 'Simulated seed');

/** The booked application: a link for roles that may open applications; Collections cannot (AC-S8A-19), so it gets text only. */
export function applicationReference(role: Role, applicationId: string): { text: string; href: string | null } {
  const short = applicationId.slice(0, 8);
  return CASE_ROLES.includes(role)
    ? { text: `Application ${short}`, href: `/applications/${applicationId}` }
    : { text: `Application reference ${short} (Collections cannot open applications)`, href: null };
}

export const missedInstallmentLine = (m: MissedInstallmentDto, money: (value: string) => string): string => `Installment ${m.number}, due ${m.dueDate}, ${money(m.amount)}`;

/** Installments the history says were marked missed that the case's figures do not hold yet: they count after the next feed load. */
export function waitingInstallments(missed: MissedInstallmentDto[], history: Pick<CaseHistoryDto, 'kind' | 'detail'>[]): number[] {
  const held = new Set(missed.map((m) => m.number));
  const marked = history.filter((h) => h.kind === 'installment_missed').map((h) => (h.detail as { installment?: number } | null)?.installment);
  return [...new Set(marked)].filter((n): n is number => typeof n === 'number' && !held.has(n)).sort((a, b) => a - b);
}

export function waitingInstallmentsNote(numbers: number[]): string | null {
  if (numbers.length === 0) return null;
  const many = numbers.length > 1;
  return `${many ? 'Installments' : 'Installment'} ${numbers.join(', ')} ${many ? 'were' : 'was'} marked missed after the last feed load. ${many ? 'They count' : 'It counts'} in these figures after the next load.`;
}

const PROMISE_WORDS = { open: 'Open', kept: 'Kept', broken: 'Broken' } as const;
export const promiseStatusWords = (status: keyof typeof PROMISE_WORDS): string => PROMISE_WORDS[status];

/** The result of a feed load in one sentence. */
export function loadResultWords(r: { opened: number; refreshed: number; cured: number; promisesKept: number; promisesBroken: number }): string {
  const parts = [`${r.opened} opened`, `${r.refreshed} refreshed`, `${r.cured} cured`];
  if (r.promisesKept > 0) parts.push(`${r.promisesKept} promise${r.promisesKept === 1 ? '' : 's'} kept`);
  if (r.promisesBroken > 0) parts.push(`${r.promisesBroken} promise${r.promisesBroken === 1 ? '' : 's'} broken`);
  return `Feed loaded: ${parts.join(', ')}.`;
}
