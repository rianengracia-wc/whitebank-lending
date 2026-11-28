/** Tenant branding and localisation (LND-PLT-003). Only branding and formatting live here: no secret, ever. */
export interface ThemeColours {
  /** Buttons, headings, the active navigation entry. */
  primary: string;
  /** The brand gold: the monogram and brand moments. */
  accent: string;
  /** Gold as text on light surfaces; must be readable (4.5:1) on the page and card backgrounds. */
  accentInk: string;
  sidebar: string;
  /** The keyboard focus ring. */
  ring: string;
}

export const DATE_STYLES = ['short', 'medium', 'long'] as const;
export type DateStyle = (typeof DATE_STYLES)[number];

export interface TenantSettingsDto {
  version: number;
  productName: string;
  logoUrl: string | null;
  theme: ThemeColours;
  /** BCP 47 tag such as en-PH. It formats numbers and dates; UI text stays English (A37). */
  locale: string;
  /** ISO 4217 code, shown before the amount. */
  currency: string;
  dateStyle: DateStyle;
  /** IANA zone such as Asia/Manila. */
  timeZone: string;
}

/** The built-in default theme: used when the tenant settings cannot be fetched or fail validation. */
export const DEFAULT_TENANT_SETTINGS: TenantSettingsDto = {
  version: 1,
  productName: 'WhiteBank Lending',
  logoUrl: null,
  theme: { primary: '#2d2d3d', accent: '#a5631a', accentInk: '#8f5514', sidebar: '#1e1e29', ring: '#d88728' },
  locale: 'en-PH',
  currency: 'PHP',
  dateStyle: 'medium',
  timeZone: 'Asia/Manila',
};