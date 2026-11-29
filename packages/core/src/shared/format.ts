import { normalizeMoney } from './money';
import type { TenantSettingsDto } from './tenant';

type FormatSettings = Pick<TenantSettingsDto, 'locale' | 'currency' | 'dateStyle' | 'timeZone'>;

/**
 * "150000.00" becomes "PHP 150,000.00" (en-PH). The digit string is never converted to a number: only the locale's
 * grouping and decimal symbols are borrowed from Intl.
 * shortcut: three-digit grouping only (no Indian lakh grouping, no locales without grouping), upgrade if such a tenant appears.
 */
export function formatMoney(value: string, settings: Pick<FormatSettings, 'locale' | 'currency'>): string {
  const parts = new Intl.NumberFormat(settings.locale).formatToParts(1234567.5);
  const group = parts.find((p) => p.type === 'group')?.value ?? ',';
  const decimal = parts.find((p) => p.type === 'decimal')?.value ?? '.';
  const [whole, cents] = normalizeMoney(value).split('.');
  return `${settings.currency} ${whole!.replace(/\B(?=(\d{3})+(?!\d))/g, group)}${decimal}${cents}`;
}

/** With `seconds` the time carries seconds, so same-minute events read in order. */
export function formatDateTime(iso: string, settings: FormatSettings, seconds = false): string {
  return new Intl.DateTimeFormat(settings.locale, {
    dateStyle: settings.dateStyle,
    timeStyle: seconds ? 'medium' : 'short',
    timeZone: settings.timeZone,
  }).format(new Date(iso));
}

/** YYYY-MM-DD of the instant in the given zone. */
export function tenantDate(now: Date, timeZone: string): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
}
