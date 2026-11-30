import { INCOME_TOLERANCE_PERCENT, compareIncome, parseIncomeLine } from './index';

describe('parseIncomeLine (AC-S5B-03)', () => {
  it.each([
    ['MONTHLY-INCOME: 90,000.00', '90000.00'],
    ['MONTHLY-INCOME: 90000.5', '90000.50'],
    ['MONTHLY-INCOME: 90000', '90000.00'],
    ['MONTHLY-INCOME:1,234,567.89', '1234567.89'],
    ['header\r\nMONTHLY-INCOME: 85000.00\r\nfooter', '85000.00'],
    ['MONTHLY-INCOME: 1.00\nMONTHLY-INCOME: 2.00', '1.00'],
  ])('AC-S5B-03 %j reads %s', (text, expected) => expect(parseIncomeLine(text)).toBe(expected));

  it.each(['MONTHLY-INCOME: abc', 'no figure here', '', 'xMONTHLY-INCOME: 5', 'MONTHLY-INCOME: 1,23'])(
    'AC-S5B-03 %j reads nothing',
    (text) => expect(parseIncomeLine(text)).toBeNull(),
  );
});

describe('compareIncome (AC-S5B-07)', () => {
  it('AC-S5B-07 the tolerance is 10 percent', () => expect(INCOME_TOLERANCE_PERCENT).toBe(10));

  it.each([
    ['99000.00', 'matches', '9000.00'],
    ['81000.00', 'matches', '-9000.00'],
    ['90000.00', 'matches', '0.00'],
    ['99000.01', 'mismatch', '9000.01'],
    ['80999.99', 'mismatch', '-9000.01'],
  ])('AC-S5B-07 stated %s against declared 90000.00 is %s', (stated, outcome, difference) =>
    expect(compareIncome(stated, '90000.00')).toEqual({ outcome, difference }));

  it('AC-S5B-07 a declared income of 0 makes any positive figure a mismatch and 0 a match', () => {
    expect(compareIncome('0.01', '0.00')).toEqual({ outcome: 'mismatch', difference: '0.01' });
    expect(compareIncome('0.00', '0.00')).toEqual({ outcome: 'matches', difference: '0.00' });
  });
});
