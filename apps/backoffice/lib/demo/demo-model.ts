import { can, type MarkedInstallmentDto, type MarkMissedInstallmentBody, type Role } from '@whitebank/core/shared';
import { ApiError } from '../api';

/** Cosmetic only: the API enforces it (ADR-003). */
export const canUseDemoPage = (role: Role): boolean => can(role, 'control_simulators');

export interface MarkFormValues {
  installment: string;
  daysPastDue: string;
}

export const EMPTY_MARK_FORM: MarkFormValues = { installment: '', daysPastDue: '1' };

export type MarkFormErrors = Partial<Record<keyof MarkFormValues, string>>;

const INT = /^\d+$/;

/** Mirrors the API's checks so a mistake shows before the call; the API stays the authority. */
export function validateMarkForm(v: MarkFormValues, loan: { tenorMonths: number; missedInstallments: number[] }): MarkFormErrors {
  const errors: MarkFormErrors = {};
  const n = INT.test(v.installment) ? Number(v.installment) : NaN;
  if (!(n >= 1 && n <= loan.tenorMonths)) errors.installment = `Choose an installment from 1 to ${loan.tenorMonths}.`;
  else if (loan.missedInstallments.includes(n)) errors.installment = 'That installment is already marked missed.';
  const d = INT.test(v.daysPastDue) ? Number(v.daysPastDue) : NaN;
  if (!(d >= 1 && d <= 365)) errors.daysPastDue = 'Enter whole days from 1 to 365.';
  return errors;
}

export const toMarkBody = (v: MarkFormValues): MarkMissedInstallmentBody => ({ installment: Number(v.installment), daysPastDue: Number(v.daysPastDue) });

/** A 422 shows beside its fields. */
export function markFieldErrors(error: unknown): MarkFormErrors {
  if (!(error instanceof ApiError) || error.status !== 422) return {};
  const { installment, daysPastDue } = error.fieldErrors;
  return { ...(installment && { installment }), ...(daysPastDue && { daysPastDue }) };
}

/** The refusal in words, by status; the 409 is INSTALLMENT_ALREADY_MISSED, the only conflict this route has. */
export function markErrorMessage(error: unknown): string {
  if (!(error instanceof ApiError)) return 'Something went wrong. Try again.';
  if (error.status === 409) return 'That installment is already marked missed.';
  if (error.status === 403) return 'Only the demo operator can mark installments, and only while demo mode is on.';
  if (error.status === 404) return 'That loan was not found. Refresh the list.';
  return error.message;
}

export const tenorWords = (n: number): string => `${n} ${n === 1 ? 'installment' : 'installments'}`;

export const missedWords = (missed: number[]): string => (missed.length === 0 ? 'None missed' : `Missed: ${missed.join(', ')}`);

export const markResultWords = (r: MarkedInstallmentDto, money: (value: string) => string): string =>
  `Installment ${r.installment} of ${r.accountNumber} marked missed, ${r.daysPastDue} days past due, due ${r.dueDate}, ${money(r.amount)}. Simulated. Sign in as Collections and load the feed.`;
