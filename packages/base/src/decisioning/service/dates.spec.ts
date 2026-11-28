import { manilaDate } from './dates';

describe('manilaDate', () => {
  it('is already the next day in Manila at 20:00 UTC (04:00 local)', () => {
    expect(manilaDate(new Date('2026-11-27T20:00:00Z'))).toBe('2026-11-28');
  });

  it('is still the same day at 15:59 UTC (23:59 local)', () => {
    expect(manilaDate(new Date('2026-11-27T15:59:00Z'))).toBe('2026-11-27');
  });
});