import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Role } from '@whitebank/core/shared';

const jar = vi.hoisted(() => ({ token: undefined as string | undefined }));
vi.mock('next/headers', () => ({
  cookies: async () => ({ get: () => (jar.token ? { value: jar.token } : undefined) }),
}));
const redirectMock = vi.hoisted(() => vi.fn((url: string) => { throw new Error(`NEXT_REDIRECT:${url}`); }));
vi.mock('next/navigation', async () => {
  const t = await import('../../test-support');
  return { redirect: redirectMock, useRouter: () => t.router, usePathname: () => t.nav.pathname, useSearchParams: () => new URLSearchParams() };
});

import LoginPage from './page';
import { homeFor } from '../../lib/server';
import { USERS } from '../../test-support';

const stubMe = (role: Role | null) =>
  vi.stubGlobal('fetch', vi.fn(async () => (role ? new Response(JSON.stringify(USERS[role])) : new Response('{}', { status: 401 }))));

afterEach(() => {
  jar.token = undefined;
  redirectMock.mockClear();
  vi.unstubAllGlobals();
});

describe('login page', () => {
  it.each<Role>(['loan_officer', 'approver', 'loan_ops', 'compliance', 'tenant_admin', 'collections'])(
    'AC-LGN-08 a signed-in %s who opens /login is sent to their home screen',
    async (role) => {
      jar.token = 't';
      stubMe(role);
      await expect(LoginPage()).rejects.toThrow(`NEXT_REDIRECT:${homeFor(role)}`);
      expect(redirectMock).toHaveBeenCalledWith(homeFor(role));
    },
  );

  it('AC-LGN-08 a signed-out visitor is not redirected and gets the form', async () => {
    stubMe(null);
    const el = await LoginPage();
    expect(redirectMock).not.toHaveBeenCalled();
    expect(el).toBeTruthy();
  });

  it('AC-LGN-08 an expired token (API refuses it) is not redirected', async () => {
    jar.token = 'expired';
    stubMe(null);
    await LoginPage();
    expect(redirectMock).not.toHaveBeenCalled();
  });
});
