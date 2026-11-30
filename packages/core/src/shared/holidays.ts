/**
 * Holiday calendar and business-day rules (LND-PLT-005). One implementation for the API and the screens.
 * A business day is a calendar day in the calendar's time zone that is not a Saturday, a Sunday or a listed holiday;
 * one business day is 24 hours of business time (A-S9c-2). Whole seconds, no floats on money (none here).
 */

export type HolidayKind = 'regular' | 'special_non_working';

export interface HolidayDto {
  /** ISO date, YYYY-MM-DD, in the calendar's time zone. */
  date: string;
  name: string;
  kind: HolidayKind;
}

/** The tenant's active holiday calendar. SIMULATED seed data, not an official proclamation. */
export interface HolidayCalendarDto {
  version: number;
  timeZone: string;
  simulated: true;
  holidays: HolidayDto[];
}

/** A day a window did not count: a weekend day (`name` null) or a holiday (its name). */
export interface NonBusinessDay {
  date: string;
  name: string | null;
}

export const BUSINESS_DAY_SECONDS = 86400;

const DAY_MS = 86_400_000;
const MAX_DAYS = 3660;

const holidayNames = new WeakMap<HolidayCalendarDto, Map<string, string>>();
function names(cal: HolidayCalendarDto): Map<string, string> {
  let m = holidayNames.get(cal);
  if (!m) holidayNames.set(cal, (m = new Map(cal.holidays.map((h) => [h.date, h.name]))));
  return m;
}

const zoneParts = new Map<string, Intl.DateTimeFormat>();
/** Milliseconds the zone is ahead of UTC at an instant. */
function offsetMs(ms: number, timeZone: string): number {
  let f = zoneParts.get(timeZone);
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', { timeZone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' });
    zoneParts.set(timeZone, f);
  }
  const p = Object.fromEntries(f.formatToParts(new Date(ms)).map((x) => [x.type, Number(x.value)]));
  return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - Math.floor(ms / 1000) * 1000;
}

const localDate = (ms: number, tz: string): string => new Date(ms + offsetMs(ms, tz)).toISOString().slice(0, 10);
const nextDate = (date: string): string => new Date(Date.parse(`${date}T00:00:00Z`) + DAY_MS).toISOString().slice(0, 10);
// shortcut: a day is 24 h from its local midnight, found from the zone's offset at that instant; right for Asia/Manila (UTC+8, no DST), an hour off on a clock-change day elsewhere. Upgrade when a tenant zone has DST.
const dayStart = (date: string, tz: string): number => {
  const guess = Date.parse(`${date}T00:00:00Z`);
  return guess - offsetMs(guess, tz);
};

export function isBusinessDay(date: string, cal: HolidayCalendarDto): boolean {
  const dow = new Date(`${date}T00:00:00Z`).getUTCDay();
  return dow !== 0 && dow !== 6 && !names(cal).has(date);
}

/** Business time from one instant to another, in whole seconds; 0 when the end is not after the start. */
export function businessSeconds(from: Date, to: Date, cal: HolidayCalendarDto): number {
  if (!(to.getTime() > from.getTime())) return 0;
  let total = 0;
  let day = localDate(from.getTime(), cal.timeZone);
  for (let i = 0; i < MAX_DAYS; i++) {
    const start = dayStart(day, cal.timeZone);
    if (start >= to.getTime()) break;
    const next = nextDate(day);
    if (isBusinessDay(day, cal)) total += Math.max(0, Math.min(dayStart(next, cal.timeZone), to.getTime()) - Math.max(start, from.getTime()));
    day = next;
  }
  return Math.round(total / 1000);
}

/** The first instant at which the business time since `start` reaches `seconds`. */
export function addBusinessSeconds(start: Date, seconds: number, cal: HolidayCalendarDto): Date {
  let remaining = seconds * 1000;
  let day = localDate(start.getTime(), cal.timeZone);
  for (let i = 0; i < MAX_DAYS; i++) {
    const from = Math.max(dayStart(day, cal.timeZone), start.getTime());
    const next = nextDate(day);
    if (isBusinessDay(day, cal)) {
      const available = dayStart(next, cal.timeZone) - from;
      if (remaining <= available) return new Date(from + remaining);
      remaining -= available;
    }
    day = next;
  }
  return new Date(start.getTime() + seconds * 1000);
}

/** The non-business days between two instants (inclusive of the local day of each), in date order. */
export function nonBusinessDays(from: Date, to: Date, cal: HolidayCalendarDto): NonBusinessDay[] {
  const out: NonBusinessDay[] = [];
  const last = localDate(to.getTime(), cal.timeZone);
  let day = localDate(from.getTime(), cal.timeZone);
  for (let i = 0; i < MAX_DAYS && day <= last; i++) {
    if (!isBusinessDay(day, cal)) out.push({ date: day, name: names(cal).get(day) ?? null });
    day = nextDate(day);
  }
  return out;
}
