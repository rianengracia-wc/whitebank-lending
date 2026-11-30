import { describe, expect, it } from 'vitest';
import { ApiError } from '../api';
import { canUseDemoPage, markErrorMessage, markFieldErrors, markResultWords, missedWords, tenorWords, toMarkBody, validateMarkForm } from './demo-model';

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
