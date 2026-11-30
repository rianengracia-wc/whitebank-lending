import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';

const jar = vi.hoisted(() => ({ token: undefined as string | undefined, set: vi.fn(), delete: vi.fn() }));
vi.mock('next/headers', () => ({
  cookies: async () => ({ get: () => (jar.token ? { value: jar.token } : undefined), set: jar.set, delete: jar.delete }),
}));
vi.mock('next/font/google', () => {
  const font = () => ({ variable: 'font-var' });
  return { Manrope: font, Bricolage_Grotesque: font, JetBrains_Mono: font };
});
vi.mock('next/navigation', async () => {
  const t = await import('../../test-support');
  return { useRouter: () => t.router, usePathname: () => t.nav.pathname, useSearchParams: () => new URLSearchParams() };
});

import RootLayout from '../../app/layout';
import { POST as signIn } from '../../app/api/session/route';
import { GET as bffGet } from '../../app/api/bff/[...path]/route';
import { DEFAULT_TENANT_SETTINGS } from '@whitebank/core/shared';
import { apiBaseUrl, appEnv, consoleEnvProblem, fetchCurrentUser } from '../server';
import { fetchTenantSettings } from './tenant';
import { USERS } from '../../test-support';

afterEach(() => {
  jar.token = undefined;
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('consoleEnvProblem', () => {
  it('names API_BASE_URL when production has APP_ENV but no API address', () => {
    expect(consoleEnvProblem({ NODE_ENV: 'production', APP_ENV: 'staging' })).toBe('API_BASE_URL');
  });
  it('names APP_ENV when production has no environment name, checked first', () => {
    expect(consoleEnvProblem({ NODE_ENV: 'production', API_BASE_URL: 'https://api.test' })).toBe('APP_ENV');
    expect(consoleEnvProblem({ NODE_ENV: 'production' })).toBe('APP_ENV');
  });
  it('names APP_ENV for an unknown value, and never returns the value', () => {
    expect(consoleEnvProblem({ NODE_ENV: 'production', APP_ENV: 'prod', API_BASE_URL: 'https://api.test' })).toBe('APP_ENV');
  });
  it('is null in production when both are set, and outside production with nothing set', () => {
    expect(consoleEnvProblem({ NODE_ENV: 'production', APP_ENV: 'develop', API_BASE_URL: 'https://api.test' })).toBeNull();
    expect(consoleEnvProblem({ NODE_ENV: 'development' })).toBeNull();
    expect(consoleEnvProblem({})).toBeNull();
  });
});

describe('appEnv and apiBaseUrl', () => {
  it('outside production: develop and the local API by default, trailing slash stripped', () => {
    vi.stubEnv('NODE_ENV', 'test');
    vi.stubEnv('APP_ENV', '');
    vi.stubEnv('API_BASE_URL', '');
    expect(appEnv()).toBe('develop');
    expect(apiBaseUrl()).toBe('http://localhost:3001');
    vi.stubEnv('API_BASE_URL', 'http://x.test/');
    expect(apiBaseUrl()).toBe('http://x.test');
  });
  it('in production without API_BASE_URL throws an error naming it', () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('API_BASE_URL', '');
    expect(() => apiBaseUrl()).toThrow(/API_BASE_URL/);
  });
});

describe('layout', () => {
  const page = async () => renderToStaticMarkup(await RootLayout({ children: <p>content</p> }));
  const stubMe = (signedIn: boolean) =>
    vi.stubGlobal('fetch', vi.fn(async (url: string) => (String(url).endsWith('/auth/me') && signedIn ? new Response(JSON.stringify(USERS.loan_officer)) : new Response('{}', { status: 401 }))));

  it.each([
    ['APP_ENV', { APP_ENV: '', API_BASE_URL: 'https://api.test' }],
    ['APP_ENV', { APP_ENV: 'prod', API_BASE_URL: 'https://api.test' }],
    ['API_BASE_URL', { APP_ENV: 'staging', API_BASE_URL: '' }],
  ])('production without %s renders the error text instead of the page, no throw', async (name, env) => {
    vi.stubEnv('NODE_ENV', 'production');
    for (const [k, v] of Object.entries(env)) vi.stubEnv(k, v);
    stubMe(true);
    jar.token = 't';
    const html = await page();
    expect(html).toContain(`${name} is missing or invalid`);
    expect(html).not.toContain(">content<");
    expect(html).not.toContain('env-label');
  });

  it('shows the label on the signed-in branch', async () => {
    vi.stubEnv('APP_ENV', 'develop');
    stubMe(true);
    jar.token = 't';
    const html = await page();
    expect(html).toContain('>content<');
    expect(html).toMatch(/data-testid="env-label"[^>]*>(<span[^>]*>[^<]*<\/span>)?develop</);
  });

  it.each(['develop', 'staging'])('AC-LGN-10 the sign-in branch shows no environment label for APP_ENV=%s', async (env) => {
    vi.stubEnv('APP_ENV', env);
    stubMe(false);
    const html = await page();
    expect(html).toContain('>content<');
    expect(html).not.toContain('env-label');
    expect(html).not.toContain('Environment:');
  });

  it('AC-LGN-11 puts the label in the layout flow of the signed-in shell, never as a fixed overlay', async () => {
    vi.stubEnv('APP_ENV', 'develop');
    stubMe(true);
    jar.token = 't';
    const html = await page();
    expect(html).not.toMatch(/(?<![:\w-])fixed(?![\w-])/);
    expect(html).toContain('Environment: ');
  });

  it('AC-LGN-11 shows the label in the sidebar and in the phone header of the signed-in shell', async () => {
    vi.stubEnv('APP_ENV', 'develop');
    stubMe(true);
    jar.token = 't';
    const html = await page();
    expect(html.match(/data-testid="env-label"/g)).toHaveLength(2);
  });
});

describe('callers survive apiBaseUrl throwing', () => {
  const noApi = () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('API_BASE_URL', '');
  };
  it('fetchCurrentUser returns null', async () => {
    noApi();
    expect(await fetchCurrentUser('t')).toBeNull();
  });
  it('fetchTenantSettings returns the default settings', async () => {
    noApi();
    expect(await fetchTenantSettings('t')).toEqual(DEFAULT_TENANT_SETTINGS);
  });
  it('the session route answers 502', async () => {
    noApi();
    const res = await signIn(new Request('http://localhost:3000/api/session', { method: 'POST', body: '{}' }));
    expect(res.status).toBe(502);
  });
  it('the BFF route answers 502', async () => {
    noApi();
    const res = await bffGet(new Request('http://localhost:3000/api/bff/applications'), { params: Promise.resolve({ path: ['applications'] }) });
    expect(res.status).toBe(502);
  });
});
