import { ratio, sumRows } from './reports.service';

describe('collections performance helpers', () => {
  it('ratio gives 4 digits, or null when the denominator is 0', () => {
    expect(ratio(3, 4)).toBe('0.7500');
    expect(ratio('11650.50', '32950.50')).toBe('0.3536');
    expect(ratio(0, 5)).toBe('0.0000');
    expect(ratio(0, 0)).toBeNull();
  });

  it('sumRows adds money exactly and counts as integers', () => {
    const row = { cases: 1, cured: 1, contacts: 0, reached: 0, promises: 0, kept: 0, broken: 0, open: 0 };
    const t = sumRows([{ ...row, overdue: '3250.10', recovered: '3250.10' }, { ...row, cured: 0, overdue: '0.20', recovered: '0.00' }]);
    expect(t).toMatchObject({ cases: 2, cured: 1, overdue: '3250.30', recovered: '3250.10' });
  });
});
