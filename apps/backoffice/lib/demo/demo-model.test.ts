import { describe, expect, it } from 'vitest';
import { ApiError } from '../api';
import { SIMULATOR_NAMES, type SimulatorStateDto } from '@whitebank/core/shared';
import { canUseDemoPage, FAILURE_BUTTONS, isDemoModeOff, otherSwitchRows, switchErrorMessage, switchesToClear, switchSummary, switchWords, markErrorMessage, markFieldErrors, markResultWords, missedWords, tenorWords, toMarkBody, validateMarkForm } from './demo-model';

const loan = { tenorMonths: 12, missedInstallments: [2] };

describe('AC-S8B-16 mark form validation mirrors the API', () => {
  it('accepts an installment from 1 to the tenor that is not missed, days default to 1', () => {
    expect(validateMarkForm({ installment: '1', daysPastDue: '1' }, loan)).toEqual({});
    expect(validateMarkForm({ installment: '12', daysPastDue: '365' }, loan)).toEqual({});
  });

  it('refuses an installment that is empty, not an integer, out of range or already missed', () => {
    for (const v of ['', 'x', '1.5', '0', '13', '-1']) expect(validateMarkForm({ installment: v, daysPastDue: '1' }, loan).installment).toMatch(/1 to 12/);
    expect(validateMarkForm({ installment: '2', daysPastDue: '1' }, loan).installment).toMatch(/already marked missed/);
  });

  it('refuses days past due that are not an integer from 1 to 365', () => {
    for (const v of ['', '0', '366', '1.5', 'abc']) expect(validateMarkForm({ installment: '1', daysPastDue: v }, loan).daysPastDue).toBe('Enter whole days from 1 to 365.');
  });

  it('builds the body with numbers', () => {
    expect(toMarkBody({ installment: '3', daysPastDue: '35' })).toEqual({ installment: 3, daysPastDue: 35 });
  });
});

describe('AC-S8B-16 refusals in words', () => {
  it('maps 422 field errors to their fields', () => {
    const e = new ApiError(422, 'Invalid', { installment: 'Out of range.', daysPastDue: 'Too big.' });
    expect(markFieldErrors(e)).toEqual({ installment: 'Out of range.', daysPastDue: 'Too big.' });
    expect(markFieldErrors(new ApiError(409, 'x'))).toEqual({});
  });

  it('words 409, 403 and 404 and falls back to the API text', () => {
    expect(markErrorMessage(new ApiError(409, 'raw'))).toBe('That installment is already marked missed.');
    expect(markErrorMessage(new ApiError(403, 'raw'))).toMatch(/demo operator.*demo mode/i);
    expect(markErrorMessage(new ApiError(404, 'raw'))).toMatch(/not found/i);
    expect(markErrorMessage(new ApiError(500, 'The core is down.'))).toBe('The core is down.');
    expect(markErrorMessage(new Error('x'))).toBe('Something went wrong. Try again.');
  });

  it('only the demo operator uses the page', () => {
    expect(canUseDemoPage('demo_operator')).toBe(true);
    for (const r of ['loan_officer', 'collections', 'tenant_admin', 'approver'] as const) expect(canUseDemoPage(r)).toBe(false);
  });
});

describe('AC-S8B-16 list and result wording', () => {
  it('words tenor and missed installments', () => {
    expect(tenorWords(12)).toBe('12 installments');
    expect(tenorWords(1)).toBe('1 installment');
    expect(missedWords([])).toBe('None missed');
    expect(missedWords([1, 2])).toBe('Missed: 1, 2');
  });

  it('words the stored result with the Simulated label and the next step', () => {
    const r = { simulated: true as const, accountNumber: 'SIM-1234567890', installment: 1, daysPastDue: 35, dueDate: '2026-10-26', amount: '5208.33' };
    expect(markResultWords(r, (m) => `PHP ${m}`)).toBe('Installment 1 of SIM-1234567890 marked missed, 35 days past due, due 2026-10-26, PHP 5208.33. Simulated. Sign in as Collections and load the feed.');
  });
});

const allOff = (): SimulatorStateDto => Object.fromEntries(SIMULATOR_NAMES.map((n) => [n, { mode: 'off', remaining: null }])) as SimulatorStateDto;

describe('AC-S12A-01 the switch state in words', () => {
  it('words working, counted outage (singular too), outage until cleared and other modes', () => {
    expect(switchWords({ mode: 'off', remaining: null })).toBe('Working');
    expect(switchWords({ mode: 'outage', remaining: 3 })).toBe('Outage, 3 calls left');
    expect(switchWords({ mode: 'outage', remaining: 1 })).toBe('Outage, 1 call left');
    expect(switchWords({ mode: 'outage', remaining: null })).toBe('Outage until cleared');
    expect(switchWords({ mode: 'timeout', remaining: 2 })).toBe('Timeout, 2 calls left');
    expect(switchWords({ mode: 'malformed', remaining: null })).toBe('Malformed until cleared');
  });

  it('lists the four switches that have no button, in SIMULATOR_NAMES order', () => {
    const state = { ...allOff(), core: { mode: 'outage', remaining: 3 }, ocr: { mode: 'outage', remaining: null } } as SimulatorStateDto;
    const rows = otherSwitchRows(state);
    expect(rows.map((r) => r.name)).toEqual(SIMULATOR_NAMES.filter((n) => n !== 'core' && n !== 'bureau'));
    expect(rows.find((r) => r.name === 'ocr')).toMatchObject({ label: 'OCR', words: 'Outage until cleared' });
    expect(rows.find((r) => r.name === 'kyc_aml')).toMatchObject({ label: 'KYC/AML', words: 'Working' });
  });

  it('AC-S12A-01 the summary says what is armed, or that nothing is', () => {
    expect(switchSummary(allOff())).toBe('No failure is armed.');
    const state = { ...allOff(), core: { mode: 'outage', remaining: 3 }, ocr: { mode: 'outage', remaining: null } } as SimulatorStateDto;
    expect(switchSummary(state)).toBe('Armed: Core (Outage, 3 calls left), OCR (Outage until cleared).');
  });
});

describe('AC-S12A-02 AC-S12A-03 the failure buttons', () => {
  it('are the core and the bureau outage for 3 calls', () => {
    expect(FAILURE_BUTTONS.map((b) => [b.name, b.label, b.body])).toEqual([
      ['core', 'Make the next booking fail', { mode: 'outage', times: 3 }],
      ['bureau', 'Make the next bureau check fail', { mode: 'outage', times: 3 }],
    ]);
    for (const b of FAILURE_BUTTONS) expect(b.effect).toContain('3 calls');
  });
});

describe('AC-S12A-04 clear all', () => {
  it('names only the switches that are not off', () => {
    expect(switchesToClear(allOff())).toEqual([]);
    const state = { ...allOff(), core: { mode: 'outage', remaining: 3 }, ocr: { mode: 'timeout', remaining: null } } as SimulatorStateDto;
    expect(switchesToClear(state)).toEqual(['core', 'ocr']);
  });
});

describe('AC-S12A-05 AC-S12A-06 refusals', () => {
  it('reads demo mode off from a 403 only', () => {
    expect(isDemoModeOff(new ApiError(403, 'Demo mode is off'))).toBe(true);
    expect(isDemoModeOff(new ApiError(500, 'x'))).toBe(false);
    expect(isDemoModeOff(new Error('x'))).toBe(false);
    expect(isDemoModeOff(null)).toBe(false);
  });

  it('shows the API text, else a plain fallback', () => {
    expect(switchErrorMessage(new ApiError(422, 'Times must be at least 1.'))).toBe('Times must be at least 1.');
    expect(switchErrorMessage(new Error('x'))).toBe('Something went wrong. Try again.');
  });
});
