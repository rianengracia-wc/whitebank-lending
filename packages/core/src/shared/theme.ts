import { DEFAULT_TENANT_SETTINGS, type TenantSettingsDto } from './tenant';

const HEX = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;
const PAPER = '#f5f5f9';
const WHITE = '#ffffff';
const SIDEBAR_INK = '#ececf2';
/** The focus ring inside the dark sidebar (globals.css --color-ring-on-dark); not a tenant field, so the tenant's sidebar colour must keep it visible. */
const RING_ON_DARK = '#d88728';

function rgb(hex: string): [number, number, number] {
  const h = hex.length === 4 ? [...hex.slice(1)].map((c) => c + c).join('') : hex.slice(1);
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)) as [number, number, number];
}

function luminance(hex: string): number {
  const [r, g, b] = rgb(hex).map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG 2.x contrast ratio of two 3 or 6 digit hex colours. */
export function contrastRatio(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

function knownCurrency(code: string): boolean {
  try {
    const list = (Intl as unknown as { supportedValuesOf(k: string): string[] }).supportedValuesOf('currency');
    return list.includes(code);
  } catch {
    return /^[A-Z]{3}$/.test(code);
  }
}

function knownLocale(tag: string): boolean {
  try {
    return Intl.NumberFormat.supportedLocalesOf([tag]).length > 0;
  } catch {
    return false;
  }
}

export type TenantSettingsCheck = { ok: true } | { ok: false; failed: string[] };

/** Failed checks are named only (never the values): "colours", "currency", "locale", "time-zone", "contrast:<pair>". */
export function validateTenantSettings(s: TenantSettingsDto): TenantSettingsCheck {
  const failed: string[] = [];
  const t = (s?.theme ?? {}) as unknown as Record<string, unknown>;
  const colours = ['primary', 'accent', 'accentInk', 'sidebar', 'ring'];
  const coloursOk = colours.every((k) => typeof t[k] === 'string' && HEX.test(t[k] as string));
  if (!coloursOk) failed.push('colours');
  if (typeof s?.currency !== 'string' || !knownCurrency(s.currency)) failed.push('currency');
  // The logo is loaded into the page: only https or a same-origin path, never plain http.
  if (s?.logoUrl != null && !/^(https:\/\/|\/(?!\/))/.test(s.logoUrl)) failed.push('logo-url');
  if (typeof s?.locale !== 'string' || !knownLocale(s.locale)) failed.push('locale');
  try {
    new Intl.DateTimeFormat('en', { timeZone: s.timeZone });
  } catch {
    failed.push('time-zone');
  }
  if (coloursOk) {
    const pairs: [string, string, string][] = [
      ['primary-on-white', WHITE, t.primary as string],
      ['accent-ink-on-paper', t.accentInk as string, PAPER],
      ['accent-ink-on-white', t.accentInk as string, WHITE],
      ['sidebar-ink', SIDEBAR_INK, t.sidebar as string],
    ];
    for (const [name, a, b] of pairs) if (contrastRatio(a, b) < 4.5) failed.push(`contrast:${name}`);
    // The keyboard focus ring is a graphic, so it needs 3:1 (WCAG 1.4.11), not the 4.5:1 of text.
    for (const [name, b] of [['ring-on-white', WHITE], ['ring-on-paper', PAPER]] as const) if (contrastRatio(t.ring as string, b) < 3) failed.push(`contrast:${name}`);
    if (contrastRatio(RING_ON_DARK, t.sidebar as string) < 3) failed.push('contrast:ring-on-sidebar');
  }
  return failed.length ? { ok: false, failed } : { ok: true };
}

/** The candidate when it passes every check, else the built-in default theme. */
export function resolveTenantSettings(candidate: TenantSettingsDto): TenantSettingsDto {
  return validateTenantSettings(candidate).ok ? candidate : DEFAULT_TENANT_SETTINGS;
}
