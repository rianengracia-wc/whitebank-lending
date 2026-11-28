import { formatDateTime, formatMoney, tenantDate } from './format';
import { formatPeso } from './shared';
import { DEFAULT_TENANT_SETTINGS } from './shared';

const PHP = DEFAULT_TENANT_SETTINGS;

describe('tenant formatting', () => {
  it.each(['0', '0.05', '1', '12.3', '999', '1000', '150000', '150000.50', '1234567.89', '999999999999999.99', '100000000'])(
    'AC-PLT-07: PHP en-PH matches formatPeso for %s',
    (v) => {
      expect(formatMoney(v, PHP)).toBe(formatPeso(v));
    },
  );

  it('AC-PLT-07: EUR de-DE uses the locale symbols', () => {
    expect(formatMoney('1234567.89', { locale: 'de-DE', currency: 'EUR' })).toBe('EUR 1.234.567,89');
  });

  it('AC-PLT-07: a 15 digit amount keeps every digit (no float)', () => {
    expect(formatMoney('123456789012345.67', PHP)).toBe('PHP 123,456,789,012,345.67');
  });

  it('AC-PLT-07: a malformed amount is rejected', () => {
    expect(() => formatMoney('12.345', PHP)).toThrow();
    expect(() => formatMoney('abc', PHP)).toThrow();
  });

  it('AC-PLT-08: a UTC evening is the next morning in Manila', () => {
    const out = formatDateTime('2026-11-27T20:00:00Z', PHP).replace(/\s/g, ' ');
    expect(out).toMatch(/^Nov 28, 2026,? 4:00 AM$/);
    expect(tenantDate(new Date('2026-11-27T20:00:00Z'), 'Asia/Manila')).toBe('2026-11-28');
    expect(tenantDate(new Date('2026-11-27T20:00:00Z'), 'UTC')).toBe('2026-11-27');
  });
});
