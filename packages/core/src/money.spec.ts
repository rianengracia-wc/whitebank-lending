import { Money, parseMoney, toMoneyString } from './money';
import { formatPeso, isMoneyString, normalizeMoney } from './shared/money';

describe('money helpers', () => {
  it('AC-F1-24 keeps amounts with cents exact', () => {
    expect(toMoneyString(parseMoney('20000.10'))).toBe('20000.10');
    expect(toMoneyString(new Money('0.1').plus('0.2'))).toBe('0.30');
  });

  it('AC-F1-24 accepts whole amounts and one or two decimals as money strings', () => {
    expect(['1000', '1000.5', '1000.50'].every(isMoneyString)).toBe(true);
  });

  it('AC-F1-24 rejects a JSON number, extra decimals, negatives and text', () => {
    for (const bad of [1000, 1000.5, '1000.005', '-5.00', '1e3', 'abc', '', null, undefined]) {
      expect(isMoneyString(bad)).toBe(false);
      expect(() => parseMoney(bad)).toThrow();
    }
  });

  it('AC-F1-24 rounds half up to the centavo', () => {
    expect(toMoneyString('2.005')).toBe('2.01');
    expect(toMoneyString('2.004')).toBe('2.00');
  });

  it('normalizes and formats with string operations only', () => {
    expect(normalizeMoney('150000')).toBe('150000.00');
    expect(normalizeMoney('150000.5')).toBe('150000.50');
    expect(formatPeso('1234567.8')).toBe('PHP 1,234,567.80');
  });
});
