import { PortMalformedError } from './errors';
import { parseBureauResult, parseKycAmlResult, parseLoanAccountResult, parseOcrResult } from './validators';

const bureau = { file: 'full', monthlyObligations: '16200.00', existingDefault: false, delinquencies12m: 0, creditHistoryYears: 6, simulated: true, raw: {} };

import { parseDelinquencyFeed } from './validators';

describe('S8a delinquency feed contract', () => {
  const loan = (accountNumber: string) => ({ accountNumber, borrowerName: 'A', daysPastDue: 5, overdueAmount: '1.00', outstandingBalance: '2.00', source: 'seed', simulated: true });
  it('AC-S8A-27 accepts a feed of distinct accounts and refuses a repeated account number as malformed', () => {
    expect(parseDelinquencyFeed({ simulated: true, asOf: '2026-11-30', loans: [loan('A'), loan('B')] }).loans).toHaveLength(2);
    expect(() => parseDelinquencyFeed({ simulated: true, asOf: '2026-11-30', loans: [loan('A'), loan('A')] })).toThrow(/duplicate accountNumber/);
  });
});

describe('reply validators (AC-S3-06)', () => {
  it('AC-S3-06 a valid bureau reply passes', () => {
    expect(parseBureauResult(bureau)).toBe(bureau);
  });

  it.each([
    ['a file of "banana"', { ...bureau, file: 'banana' }],
    ['no monthly obligations', { ...bureau, monthlyObligations: undefined }],
    ['monthly obligations as a number', { ...bureau, monthlyObligations: 16200 }],
    ['a string instead of an object', 'garbled'],
    ['null', null],
  ])('AC-S3-06 a bureau reply with %s is malformed and keeps the raw reply', (_name, reply) => {
    try {
      parseBureauResult(reply);
      throw new Error('should have thrown');
    } catch (e) {
      expect(e).toBeInstanceOf(PortMalformedError);
      expect((e as PortMalformedError).raw).toBe(reply);
    }
  });

  it('AC-S3-06 KYC/AML and core replies are checked too', () => {
    expect(() => parseKycAmlResult({ kyc: 'pass', sanctionsHit: 'no', fraud: 'low', simulated: true })).toThrow(PortMalformedError);
    expect(parseKycAmlResult({ kyc: 'pass', sanctionsHit: false, fraud: 'low', simulated: true })).toBeTruthy();
    expect(() => parseLoanAccountResult({ principal: '1.00' })).toThrow(PortMalformedError);
    const account = { accountNumber: 'SIM-1', principal: '100.00', tenorMonths: 6, annualRate: '0.1200', schedule: [{}], totalInterest: '1.00', totalPaid: '101.00', created: true, simulated: true };
    expect(parseLoanAccountResult(account)).toBe(account);
  });
});

describe('OCR reply validator (AC-S5B-08)', () => {
  it('AC-S5B-08 a read and an unread result pass', () => {
    const read = { documentType: 'proof_of_income', statedMonthlyIncome: '90000.00', simulated: true };
    expect(parseOcrResult(read)).toBe(read);
    expect(parseOcrResult({ ...read, statedMonthlyIncome: null })).toBeTruthy();
  });

  it.each([
    ['a figure with one decimal', { documentType: 'proof_of_income', statedMonthlyIncome: '9.5', simulated: true }],
    ['a number instead of a string', { documentType: 'proof_of_income', statedMonthlyIncome: 90000, simulated: true }],
    ['another document type', { documentType: 'valid_id', statedMonthlyIncome: null, simulated: true }],
    ['simulated missing', { documentType: 'proof_of_income', statedMonthlyIncome: null }],
    ['a string', 'garbled'],
  ])('AC-S5B-08 a reply with %s is malformed', (_name, reply) => {
    expect(() => parseOcrResult(reply)).toThrow(PortMalformedError);
  });
});
