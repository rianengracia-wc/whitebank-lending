import { Money } from '@whitebank/core';
import { buildSchedule } from './schedule';

describe('buildSchedule', () => {
  it('AC-F1-23 Maria 150000.00 over 24 months at 0.1200 matches the worked example', () => {
    const s = buildSchedule('150000.00', '0.1200', 24);
    expect(s.rows).toHaveLength(24);
    expect(s.rows.slice(0, 23).every((r) => r.instalment === '7061.02')).toBe(true);
    expect(s.rows[23].instalment).toBe('7061.03');
    expect(s.totalInterest).toBe('19464.49');
    expect(s.totalPaid).toBe('169464.49');
    expect(s.rows[23].balance).toBe('0.00');
  });

  it.each([
    ['20000.00', 6],
    ['500000.00', 60],
    ['99999.99', 37],
    ['20000.10', 7],
    ['150000.00', 24],
  ])('AC-F1-23 %s over %i months reconciles to the centavo', (principal, tenor) => {
    const s = buildSchedule(principal, '0.1200', tenor);
    const sum = (f: 'instalment' | 'interest' | 'principal') => s.rows.reduce((a, r) => a.plus(r[f]), new Money(0));
    expect(sum('instalment').toFixed(2)).toBe(s.totalPaid);
    expect(sum('principal').toFixed(2)).toBe(principal);
    expect(sum('interest').toFixed(2)).toBe(s.totalInterest);
    expect(new Money(principal).plus(s.totalInterest).toFixed(2)).toBe(s.totalPaid);
    expect(s.rows[tenor - 1].balance).toBe('0.00');
  });
});
