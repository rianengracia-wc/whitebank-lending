import { addBusinessSeconds, businessSeconds, isBusinessDay, nonBusinessDays, type HolidayCalendarDto } from './holidays';

const CAL: HolidayCalendarDto = {
  version: 1,
  timeZone: 'Asia/Manila',
  simulated: true,
  holidays: [
    { date: '2026-11-01', name: "All Saints' Day", kind: 'special_non_working' }, // a Sunday
    { date: '2026-11-30', name: 'Bonifacio Day', kind: 'regular' },
    { date: '2027-12-25', name: 'Christmas Day', kind: 'regular' }, // a Saturday
  ],
};
const manila = (local: string) => new Date(`${local}+08:00`);
const HOUR = 3600;

describe('AC-HOL-05 weekends and holidays are not business days', () => {
  it.each([
    ['2026-11-28', false], // Saturday
    ['2026-11-29', false], // Sunday
    ['2026-11-30', false], // Bonifacio Day, a Monday
    ['2026-12-01', true], // Tuesday
    ['2026-11-01', false], // a holiday on a Sunday
    ['2027-12-25', false], // a holiday on a Saturday
  ])('%s business day: %s', (date, expected) => expect(isBusinessDay(date, CAL)).toBe(expected));

  it('a holiday on a weekend is one non-business day, not two', () => {
    expect(nonBusinessDays(manila('2026-10-30T10:00:00'), manila('2026-11-03T10:00:00'), CAL)).toEqual([
      { date: '2026-10-31', name: null },
      { date: '2026-11-01', name: "All Saints' Day" },
    ]);
  });
});

describe('AC-HOL-06 business time skips the non-business days', () => {
  it('Fri 17:00 to Tue 09:00 over the Monday holiday is 16 h', () => {
    expect(businessSeconds(manila('2026-11-27T17:00:00'), manila('2026-12-01T09:00:00'), CAL)).toBe(16 * HOUR);
  });
  it('Fri 17:00 to Mon 09:00 over a weekend is 16 h (57 600 s)', () => {
    expect(businessSeconds(manila('2026-11-20T17:00:00'), manila('2026-11-23T09:00:00'), CAL)).toBe(57_600);
  });
  it('Fri 17:00 to Tue 09:00 over an ordinary Monday is 40 h', () => {
    expect(businessSeconds(manila('2026-11-20T17:00:00'), manila('2026-11-24T09:00:00'), CAL)).toBe(40 * HOUR);
  });
  it('lists the days a window skipped, with the holiday name', () => {
    expect(nonBusinessDays(manila('2026-11-27T17:00:00'), manila('2026-12-01T09:00:00'), CAL)).toEqual([
      { date: '2026-11-28', name: null },
      { date: '2026-11-29', name: null },
      { date: '2026-11-30', name: 'Bonifacio Day' },
    ]);
  });
});

describe('AC-HOL-07 instants are read in the tenant time zone', () => {
  it('2026-11-27T17:00:00Z is Saturday 01:00 in Manila: its first hour is not business time', () => {
    const from = new Date('2026-11-27T17:00:00Z');
    expect(businessSeconds(from, new Date(from.getTime() + HOUR * 1000), CAL)).toBe(0);
  });
});

describe('AC-HOL-08 the due instant skips the non-business days', () => {
  it('Fri 10:00 plus 24 business hours is Tue 2026-12-01 10:00 Manila', () => {
    const start = manila('2026-11-27T10:00:00');
    const due = addBusinessSeconds(start, 24 * HOUR, CAL);
    expect(due.toISOString()).toBe(manila('2026-12-01T10:00:00').toISOString());
    expect(businessSeconds(start, due, CAL)).toBe(24 * HOUR);
  });
  it.each([
    ['2026-11-20T08:30:00', 24 * HOUR],
    ['2026-11-21T12:00:00', 24 * HOUR], // a Saturday start
    ['2026-11-26T23:00:00', 5 * HOUR],
    ['2026-11-26T23:00:00', 72 * HOUR],
    ['2027-12-23T09:15:00', 30 * HOUR],
  ])('business time from %s to its due instant equals the target %i s', (local, target) => {
    const start = manila(local);
    expect(businessSeconds(start, addBusinessSeconds(start, target, CAL), CAL)).toBe(target);
  });
});

describe('AC-HOL-09 edge cases never raise', () => {
  const t = manila('2026-11-24T10:00:00');
  it('an end before the start, or equal to it, is 0', () => {
    expect(businessSeconds(manila('2026-11-24T12:00:00'), t, CAL)).toBe(0);
    expect(businessSeconds(t, t, CAL)).toBe(0);
  });
  it('a Sunday start counts from Monday', () => {
    expect(businessSeconds(manila('2026-11-22T12:00:00'), manila('2026-11-23T06:00:00'), CAL)).toBe(6 * HOUR);
  });
  it('a year outside the calendar uses weekends only', () => {
    expect(isBusinessDay('2028-12-25', CAL)).toBe(true); // a Monday, not listed
    expect(isBusinessDay('2028-12-23', CAL)).toBe(false); // a Saturday
    expect(businessSeconds(manila('2028-12-22T17:00:00'), manila('2028-12-25T09:00:00'), CAL)).toBe(16 * HOUR);
  });
});
