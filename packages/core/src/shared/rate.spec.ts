import { formatRate } from './money';

describe('formatRate', () => {
  it('shows a stored fraction as a percentage', () => {
    expect(formatRate('0.1200')).toBe('12.00%');
    expect(formatRate('0.125')).toBe('12.50%');
    expect(formatRate('0.0875')).toBe('8.75%');
    expect(formatRate('1')).toBe('100.00%');
  });
});