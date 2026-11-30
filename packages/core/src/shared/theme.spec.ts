import { DEFAULT_TENANT_SETTINGS, type TenantSettingsDto } from './tenant';
import { contrastRatio, resolveTenantSettings, validateTenantSettings } from './theme';

const withTheme = (theme: Partial<TenantSettingsDto['theme']>): TenantSettingsDto => ({
  ...DEFAULT_TENANT_SETTINGS,
  theme: { ...DEFAULT_TENANT_SETTINGS.theme, ...theme },
});

describe('tenant settings validation', () => {
  it('AC-PLT-03: the default and a valid record pass', () => {
    expect(validateTenantSettings(DEFAULT_TENANT_SETTINGS)).toEqual({ ok: true });
    expect(validateTenantSettings({ ...withTheme({ accent: '#abc' }), currency: 'EUR', locale: 'de-DE' })).toEqual({ ok: true });
  });

  it('AC-PLT-03: contrast of white on black is 21', () => {
    expect(contrastRatio('#fff', '#000000')).toBeCloseTo(21, 5);
  });

  it('the default focus ring is at least 3:1 on a white card and on the page, so keyboard focus is visible (WCAG 1.4.11)', () => {
    expect(contrastRatio(DEFAULT_TENANT_SETTINGS.theme.ring, '#ffffff')).toBeGreaterThanOrEqual(3);
    expect(contrastRatio(DEFAULT_TENANT_SETTINGS.theme.ring, '#f5f5f9')).toBeGreaterThanOrEqual(3);
  });

  it('a focus ring that is under 3:1 on white or on the page is rejected, naming the pair, and the default is served', () => {
    const faint = withTheme({ ring: '#d88728' });
    const check = validateTenantSettings(faint);
    expect(check).toEqual({ ok: false, failed: ['contrast:ring-on-white', 'contrast:ring-on-paper'] });
    expect(resolveTenantSettings(faint)).toBe(DEFAULT_TENANT_SETTINGS);
    expect(validateTenantSettings(withTheme({ ring: '#1d4ed8' }))).toEqual({ ok: true });
  });

  it('a sidebar colour that hides the focus ring inside the sidebar (under 3:1) is rejected, naming the pair, even when its text is readable', () => {
    const midDark = withTheme({ sidebar: '#5a5a7a' });
    expect(contrastRatio('#ececf2', '#5a5a7a')).toBeGreaterThanOrEqual(4.5);
    expect(validateTenantSettings(midDark)).toEqual({ ok: false, failed: ['contrast:ring-on-sidebar'] });
    expect(resolveTenantSettings(midDark)).toBe(DEFAULT_TENANT_SETTINGS);
    expect(validateTenantSettings(withTheme({ sidebar: '#14141c' }))).toEqual({ ok: true });
  });

  it('AC-PLT-03: a low-contrast accent ink is rejected and the default served', () => {
    const bad = withTheme({ accentInk: '#e0c060' });
    const res = validateTenantSettings(bad);
    expect(res).toEqual({ ok: false, failed: ['contrast:accent-ink-on-paper', 'contrast:accent-ink-on-white'] });
    expect(resolveTenantSettings(bad)).toBe(DEFAULT_TENANT_SETTINGS);
  });

  it('AC-PLT-03: a light primary and a light sidebar are rejected', () => {
    expect(validateTenantSettings(withTheme({ primary: '#ffff00' }))).toEqual({ ok: false, failed: ['contrast:primary-on-white'] });
    // A light sidebar also hides the amber focus ring that is drawn inside the sidebar, so that pair fails with it.
    expect(validateTenantSettings(withTheme({ sidebar: '#eeeeee' }))).toEqual({ ok: false, failed: ['contrast:sidebar-ink', 'contrast:ring-on-sidebar'] });
  });

  it('AC-PLT-03: a colour that is not a colour is rejected', () => {
    expect(validateTenantSettings(withTheme({ ring: 'red' }))).toEqual({ ok: false, failed: ['colours'] });
    expect(validateTenantSettings(withTheme({ primary: '#12345' }))).toEqual({ ok: false, failed: ['colours'] });
  });

  it('AC-PLT-03: an unknown currency, locale or time zone is rejected', () => {
    expect(validateTenantSettings({ ...DEFAULT_TENANT_SETTINGS, currency: 'ZZZ' })).toEqual({ ok: false, failed: ['currency'] });
    expect(validateTenantSettings({ ...DEFAULT_TENANT_SETTINGS, locale: 'not a locale' })).toEqual({ ok: false, failed: ['locale'] });
    expect(validateTenantSettings({ ...DEFAULT_TENANT_SETTINGS, timeZone: 'Mars/Base' })).toEqual({ ok: false, failed: ['time-zone'] });
  });

  it('AC-PLT-03: the failure names the check and never echoes the values', () => {
    const res = validateTenantSettings({ ...withTheme({ ring: 'secretcolour' }), currency: 'QQQ', locale: 'xx-secret' });
    expect(JSON.stringify(res)).not.toMatch(/secretcolour|QQQ|xx-secret/);
    expect(res).toEqual({ ok: false, failed: ['colours', 'currency', 'locale'] });
  });

  it('AC-PLT-03: a logo must be https or a same-origin path', () => {
    const logo = (logoUrl: string) => validateTenantSettings({ ...DEFAULT_TENANT_SETTINGS, logoUrl });
    expect(logo('https://cdn.example.com/logo.svg')).toEqual({ ok: true });
    expect(logo('/logo.svg')).toEqual({ ok: true });
    expect(logo('http://cdn.example.com/logo.svg')).toEqual({ ok: false, failed: ['logo-url'] });
    expect(logo('//cdn.example.com/logo.svg')).toEqual({ ok: false, failed: ['logo-url'] });
  });
});
