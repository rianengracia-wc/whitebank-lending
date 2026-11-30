import { compareMoney } from './money';

describe('compareMoney', () => {
  it('compares exact decimals around a limit without floats', () => {
    expect(compareMoney('1000000.01', '1000000.00')).toBe(1);
    expect(compareMoney('1000000.00', '1000000.00')).toBe(0);
    expect(compareMoney('999999.99', '1000000.00')).toBe(-1);
  });

  it('treats a missing decimal part and leading zeros as the same value', () => {
    expect(compareMoney('120000', '120000.00')).toBe(0);
    expect(compareMoney('0005.50', '5.5')).toBe(0);
    expect(compareMoney('9999999999999999.99', '9999999999999999.98')).toBe(1);
  });

  it('refuses a value that is not a money string', () => {
    expect(() => compareMoney('1e6', '1')).toThrow();
  });
});