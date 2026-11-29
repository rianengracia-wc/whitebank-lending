import { tenantDate, type CollectionsConfig } from '@whitebank/core';

export interface ContactRuleFailure {
  code: 'CONTACT_OUTSIDE_HOURS' | 'CONTACT_FREQUENCY_LIMIT';
  message: string;
}

const pad = (n: number) => String(n).padStart(2, '0');

/** Hour and minute of the instant in the given time zone. */
function clockIn(now: Date, timeZone: string): { hour: number; minute: number } {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(now);
  const num = (t: string) => Number(parts.find((p) => p.type === t)?.value ?? 0);
  return { hour: num('hour'), minute: num('minute') };
}

/**
 * The contact rules (LND-CLX-007): permitted hours and frequency, by the server clock in the tenant time zone. Pure, so the
 * hour edges and the day and rolling-window limits are tested without a database. `earlier` are the times of the stored contacts.
 */
export function checkContactRules(config: CollectionsConfig, timeZone: string, now: Date, earlier: Date[]): ContactRuleFailure | null {
  const r = config.contactRules;
  const { hour, minute } = clockIn(now, timeZone);
  if (hour < r.startHour || hour >= r.endHour) {
    return {
      code: 'CONTACT_OUTSIDE_HOURS',
      message: `Contacts are allowed from ${pad(r.startHour)}:00 to ${pad(r.endHour)}:00 (${timeZone}). It is ${pad(hour)}:${pad(minute)} now.`,
    };
  }
  const today = tenantDate(now, timeZone);
  const sameDay = earlier.filter((t) => tenantDate(t, timeZone) === today).length;
  if (sameDay >= r.maxPerDay) {
    return {
      code: 'CONTACT_FREQUENCY_LIMIT',
      message: `This case already has ${sameDay} contact${sameDay === 1 ? '' : 's'} today; the limit is ${r.maxPerDay} per day.`,
    };
  }
  const since = now.getTime() - r.windowDays * 24 * 60 * 60 * 1000;
  const inWindow = earlier.filter((t) => t.getTime() > since).length;
  if (inWindow >= r.maxPerWindow) {
    return {
      code: 'CONTACT_FREQUENCY_LIMIT',
      message: `This case already has ${inWindow} contacts in the last ${r.windowDays} days; the limit is ${r.maxPerWindow}.`,
    };
  }
  return null;
}
