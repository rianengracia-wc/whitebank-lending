import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { renderToStaticMarkup } from 'react-dom/server';
import { DEFAULT_TENANT_SETTINGS, type TenantSettingsDto } from '@whitebank/core/shared';
import { validateTenantSettings } from '@whitebank/core/shared';

const jar = vi.hoisted(() => ({ token: undefined as string | undefined }));
vi.mock('next/headers', () => ({ cookies: async () => ({ get: () => (jar.token ? { value: jar.token } : undefined) }) }));
vi.mock('next/font/google', () => {
  const font = () => ({ variable: 'font-var' });
  return { Manrope: font, Bricolage_Grotesque: font, JetBrains_Mono: font };
});

import RootLayout, { generateMetadata } from '../../app/layout';
import { StaffShell } from './staff-shell';
import { CaseView } from '../case/case-view';
import { fetchTenantSettings } from '../../lib/shared/tenant';
import { USERS, application, approvedDecision, history, mockApi, renderAs, withQueries } from '../../test-support';
import { TenantProvider } from '../../lib/shared/tenant-context';

vi.mock('next/navigation', async () => {
  const t = await import('../../test-support');
  return { useRouter: () => t.router, usePathname: () => t.nav.pathname, useSearchParams: () => new URLSearchParams() };
});

const GREEN: TenantSettingsDto = {
  ...DEFAULT_TENANT_SETTINGS,
  version: 2,
  productName: 'Verde Credit',
  theme: { primary: '#14532d', accent: '#0f766e', accentInk: '#0f5f5a', sidebar: '#0f2d2a', ring: '#0f766e' },
  currency: 'EUR',
  locale: 'de-DE',
};
const BLUE: TenantSettingsDto = {
  ...GREEN,
  productName: 'Azul Bank',
  theme: { primary: '#1e3a8a', accent: '#1d4ed8', accentInk: '#1e40af', sidebar: '#172554', ring: '#1d4ed8' },
};

/** Stubs the two API calls the layout makes (never the real network). */
function stubApi(settings: unknown | 'down') {
  vi.stubGlobal('fetch', vi.fn(async (url: string) => {
    if (String(url).endsWith('/auth/me')) return new Response(JSON.stringify(USERS.loan_officer));
    if (settings === 'down') throw new Error('ECONNREFUSED');
    return new Response(JSON.stringify(settings));
  }));
}
const page = async () => renderToStaticMarkup(await RootLayout({ children: <p>content</p> }));

afterEach(() => { jar.token = undefined; });

describe('tenant theming in the console', () => {
  it('fixtures pass the core validation', () => {
    expect(validateTenantSettings(GREEN).ok).toBe(true);
    expect(validateTenantSettings(BLUE).ok).toBe(true);
  });

  it('AC-PLT-04 a signed-in page carries the tenant variables, name and title in its first response', async () => {
    jar.token = 't';
    stubApi(GREEN);
    const html = await page();
    expect(html).toContain('--color-primary:#14532d');
    expect(html).toContain('--color-accent:#0f766e');
    expect(html).toContain('--color-accent-ink:#0f5f5a');
    expect(html).toContain('--color-sidebar:#0f2d2a');
    expect(html).toContain('--color-ring:#0f766e');
    expect(html).toContain('Verde Credit');
    expect(await generateMetadata()).toEqual({ title: { default: 'Verde Credit', template: '%s · Verde Credit' } });
  });

  it('AC-PLT-04 the sign-in page (no token) carries the default theme and name', async () => {
    const f = vi.fn();
    vi.stubGlobal('fetch', f);
    const html = await page();
    expect(html).toContain(`--color-primary:${DEFAULT_TENANT_SETTINGS.theme.primary}`);
    expect(f).not.toHaveBeenCalledWith(expect.stringContaining('/tenant-config'), expect.anything());
    expect((await generateMetadata()).title).toMatchObject({ default: 'WhiteBank Lending' });
  });

  it('AC-PLT-06 an unreachable API or an invalid record falls back to the default and the page still renders', async () => {
    jar.token = 't';
    stubApi('down');
    let html = await page();
    expect(html).toContain('WhiteBank Lending');
    expect(html).toContain(`--color-accent:${DEFAULT_TENANT_SETTINGS.theme.accent}`);
    stubApi({ ...GREEN, theme: { ...GREEN.theme, accent: 'not-a-colour' } });
    html = await page();
    expect(html).toContain('WhiteBank Lending');
    expect(html).not.toContain('Verde Credit');
    expect(await fetchTenantSettings('t')).toEqual(DEFAULT_TENANT_SETTINGS);
  });

  it('AC-PLT-05 two tenants render a different name and accent in an identical layout', async () => {
    jar.token = 't';
    const strip = (h: string, s: TenantSettingsDto) =>
      h.split(s.productName).join('NAME').replace(/style="[^"]*"/, '').replace(/<img[^>]*>/g, '').replace(/<span aria-hidden="true"[^>]*>.<\/span>/g, '');
    stubApi(GREEN);
    const a = await page();
    stubApi(BLUE);
    const b = await page();
    expect(a).toContain('--color-accent:#0f766e');
    expect(b).toContain('--color-accent:#1d4ed8');
    expect(b).toContain('Azul Bank');
    expect(strip(a, GREEN)).toBe(strip(b, BLUE));
  });

  it('AC-PLT-05 the shell shows the logo with the product name as alt, or a monogram without one', () => {
    const { unmount } = render(withQueries(<TenantProvider settings={{ ...BLUE, logoUrl: 'https://cdn.example/azul.png' }}><StaffShell user={USERS.loan_officer}>x</StaffShell></TenantProvider>));
    const logo = screen.getAllByAltText('Azul Bank')[0]!;
    expect(logo).toHaveAttribute('src', 'https://cdn.example/azul.png');
    expect(logo).toHaveAttribute('width', '32');
    unmount();
    render(withQueries(<TenantProvider settings={GREEN}><StaffShell user={USERS.loan_officer}>x</StaffShell></TenantProvider>));
    expect(screen.queryByRole('img')).toBeNull();
    expect(screen.getAllByText('Verde Credit').length).toBeGreaterThan(0);
    expect(screen.getAllByText('V').length).toBeGreaterThan(0);
  });

  it('AC-PLT-07 a case for a EUR de-DE tenant reads EUR 150.000,00', async () => {
    mockApi({
      'GET /applications/app-1': application(),
      'GET /applications/app-1/history': history,
      'GET /applications/app-1/decision': approvedDecision,
    });
    renderAs('approver', <CaseView id="app-1" />, GREEN);
    expect(await screen.findByText(/EUR 150.000,00/)).toBeInTheDocument();
    expect(screen.queryByText(/PHP/)).toBeNull();
  });
});
