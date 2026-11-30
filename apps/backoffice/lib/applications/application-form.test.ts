import { describe, expect, it } from 'vitest';
import { ApiError } from '../api';
import { applicationSchema, EMPTY_FORM, placeApiError, toFieldName, toNewApplication } from './application-form';

const valid = { ...EMPTY_FORM, applicantId: 'a', productId: 'p', amount: '150000.00', tenorMonths: '24', credit_check: true, data_processing: true, terms: true };

describe('applicationSchema', () => {
  it('accepts a complete form', () => {
    expect(applicationSchema.safeParse(valid).success).toBe(true);
  });

  it('names each problem: an amount with three decimals, a tenor that is not whole months, a missing consent', () => {
    const r = applicationSchema.safeParse({ ...valid, amount: '1.234', tenorMonths: '2.5', terms: false });
    expect(r.success).toBe(false);
    const fields = r.success ? [] : r.error.issues.map((i) => i.path[0]);
    expect(fields).toEqual(expect.arrayContaining(['amount', 'tenorMonths', 'terms']));
  });
});

describe('toNewApplication', () => {
  it('keeps money a string, makes the tenor a number and sends only the granted consents', () => {
    expect(toNewApplication({ ...valid, amount: ' 150000.00 ', data_processing: false })).toEqual({
      applicantId: 'a',
      productId: 'p',
      amount: '150000.00',
      tenorMonths: 24,
      consents: ['credit_check', 'terms'],
    });
  });
});

describe('placeApiError', () => {
  it('puts field errors beside their fields, mapping a missing consent list to the last consent', () => {
    const e = new ApiError(422, 'Invalid', { amount: 'Too high', consents: 'Consent required' });
    expect(placeApiError(e)).toEqual({ fields: [['amount', 'Too high'], ['terms', 'Consent required']], message: null });
    expect(toFieldName('nope')).toBeNull();
  });

  it('turns an error with no known field into one message for the form', () => {
    expect(placeApiError(new ApiError(409, 'There is already an open application.'))).toEqual({ fields: [], message: 'There is already an open application.' });
    expect(placeApiError(new Error('x')).message).toBe('Something went wrong. Try again.');
  });
});