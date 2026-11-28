import { normalizeMoney, type TenantSettingsDto } from '@whitebank/core/shared';

type FormatSettings = Pick<TenantSettingsDto, 'locale' | 'currency' | 'dateStyle' | 'timeZone'>;

// shortcut: mirrors formatMoney/formatDateTime of @whitebank/core (format.ts). The core root entry pulls in NestJS and
// cannot be bundled for the browser, and core is not editable from this change. Replace with a core/shared export when it exists.
export function formatMoney(value: string, s: Pick<FormatSettings, 'locale' | 'currency'>): string {
  const parts = new Intl.NumberFormat(s.locale).formatToParts(1234567.5);
  const group = parts.find((p) => p.type === 'group')?.value ?? ',';
  const decimal = parts.find((p) => p.type === 'decimal')?.value ?? '.';
  const [whole, cents] = normalizeMoney(value).split('.');
  return `${s.currency} ${whole!.replace(/\B(?=(\d{3})+(?!\d))/g, group)}${decimal}${cents}`;
}

export function formatDateTime(iso: string, s: FormatSettings): string {
  return new Intl.DateTimeFormat(s.locale, { dateStyle: s.dateStyle, timeStyle: 'short', timeZone: s.timeZone }).format(new Date(iso));
}
