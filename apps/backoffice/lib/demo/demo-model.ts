import { can, SIMULATOR_NAMES, type MarkedInstallmentDto, type MarkMissedInstallmentBody, type Role, type SetSimulatorBody, type SimulatorName, type SimulatorState, type SimulatorStateDto } from '@whitebank/core/shared';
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

const SWITCH_LABELS: Record<SimulatorName, string> = {
  bureau: 'Bureau',
  kyc_aml: 'KYC/AML',
  core: 'Core',
  delinquency_feed: 'Delinquency feed',
  virus_scan: 'Virus scan',
  ocr: 'OCR',
};

/** The two failures the demo needs; the 3 is the port's bounded attempts (A-S12A-1). */
export const FAILURE_BUTTONS: { name: SimulatorName; label: string; effect: string; body: SetSimulatorBody }[] = [
  {
    name: 'core',
    label: 'Make the next booking fail',
    effect: 'Sets the core to outage for the next 3 calls; a booking uses all 3 and fails, and the switch then clears itself.',
    body: { mode: 'outage', times: 3 },
  },
  {
    name: 'bureau',
    label: 'Make the next bureau check fail',
    effect: 'Sets the bureau to outage for the next 3 calls; a credit check uses all 3 and fails, and the switch then clears itself.',
    body: { mode: 'outage', times: 3 },
  },
];

export function switchWords(s: SimulatorState): string {
  if (s.mode === 'off') return 'Working';
  const mode = s.mode.charAt(0).toUpperCase() + s.mode.slice(1);
  if (s.remaining === null) return `${mode} until cleared`;
  return `${mode}, ${s.remaining} ${s.remaining === 1 ? 'call' : 'calls'} left`;
}

/** The switches that have no button; they stay visible so one set through the API shows too. */
export const otherSwitchRows = (state: SimulatorStateDto): { name: SimulatorName; label: string; words: string }[] =>
  SIMULATOR_NAMES.filter((n) => !FAILURE_BUTTONS.some((b) => b.name === n)).map((name) => ({ name, label: SWITCH_LABELS[name], words: switchWords(state[name]) }));

export const switchLabel = (name: SimulatorName): string => SWITCH_LABELS[name];

/** One line a screen reader and a presenter can rely on: what is armed now, or that nothing is. */
export function switchSummary(state: SimulatorStateDto): string {
  const armed = SIMULATOR_NAMES.filter((n) => state[n].mode !== 'off').map((n) => `${SWITCH_LABELS[n]} (${switchWords(state[n])})`);
  return armed.length === 0 ? 'No failure is armed.' : `Armed: ${armed.join(', ')}.`;
}

export const isArmed = (s: SimulatorState): boolean => s.mode !== 'off';

export const switchesToClear = (state: SimulatorStateDto): SimulatorName[] => SIMULATOR_NAMES.filter((n) => state[n].mode !== 'off');

/** The API answers 403 to the switches when demo mode is off (the console never reads the flag itself). */
export const isDemoModeOff = (error: unknown): boolean => error instanceof ApiError && error.status === 403;

export const switchErrorMessage = (error: unknown): string => (error instanceof ApiError ? error.message : 'Something went wrong. Try again.');

export const markResultWords = (r: MarkedInstallmentDto, money: (value: string) => string): string =>
  `Installment ${r.installment} of ${r.accountNumber} marked missed, ${r.daysPastDue} days past due, due ${r.dueDate}, ${money(r.amount)}. Simulated. Sign in as Collections and load the feed.`;
