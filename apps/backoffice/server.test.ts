// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

const jar = vi.hoisted(() => ({ set: vi.fn(), delete: vi.fn(), get: vi.fn() }));
vi.mock('next/headers', () => ({ cookies: async () => jar }));

import { proxy } from './proxy';
import { DELETE as signOut, POST as signIn } from './app/api/session/route';
import { GET as bffGet, POST as bffPost } from './app/api/bff/[...path]/route';
import { SESSION_COOKIE, fetchCurrentUser, homeFor } from './lib/server';

beforeEach(() => {
  vi.clearAllMocks();
});

describe('proxy (middleware): unsigned user is sent to sign-in', () => {
  const req = (path: string, token?: string) =>
    new NextRequest(`http://localhost:3000${path}`, token ? { headers: { cookie: `${SESSION_COOKIE}=${token}` } } : {});

  it('redirects an unsigned user opening any screen to /login', () => {
    for (const path of ['/', '/applications', '/applications/new', '/booking', '/anything']) {
      const res = proxy(req(path));
      expect(res.status).toBe(307);
      expect(new URL(res.headers.get('location')!).pathname).toBe('/login');
    }
  });

  it('lets /login and /api/session through unsigned, and a signed-in user through everywhere', () => {
    expect(proxy(req('/login')).headers.get('location')).toBeNull();
    expect(proxy(req('/api/session')).headers.get('location')).toBeNull();
    expect(proxy(req('/applications', 'tok')).headers.get('location')).toBeNull();
  });
});

describe('POST /api/session', () => {
  const login = (body: object = { username: 'paolo', password: 'x' }) =>
    signIn(new Request('http://localhost:3000/api/session', { method: 'POST', body: JSON.stringify(body) }));

  it('AC-F1-01 stores the token in an httpOnly, sameSite=lax cookie and returns only the user', async () => {
    const user = { id: 'u1', username: 'paolo', fullName: 'Paolo Tan', role: 'loan_officer' };
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ token: 'jwt-123', user }), { status: 200 })));
    const res = await login();
    expect(jar.set).toHaveBeenCalledWith(
      SESSION_COOKIE,
      'jwt-123',
      expect.objectContaining({ httpOnly: true, sameSite: 'lax', path: '/' }),
    );
    expect(JSON.stringify(await res.json())).not.toContain('jwt-123');
  });

  it('AC-F1-01 a wrong password sets no cookie and passes the status through', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(JSON.stringify({ detail: 'The sign-in details are not correct.' }), { status: 401 })),
    );
    const res = await login();
    expect(res.status).toBe(401);
    expect(jar.set).not.toHaveBeenCalled();
  });

  it('sign-out clears the session cookie', async () => {
    const res = await signOut();
    expect(res.status).toBe(204);
    expect(jar.delete).toHaveBeenCalledWith(SESSION_COOKIE);
  });
});

describe('/api/bff proxy', () => {
  it('adds the bearer token, forwards the Idempotency-Key and body, and passes status and body through', async () => {
    jar.get.mockReturnValue({ value: 'jwt-123' });
    const fetchMock = vi.fn(async () => new Response('{"detail":"Not allowed"}', { status: 403, headers: { 'content-type': 'application/problem+json' } }));
    vi.stubGlobal('fetch', fetchMock);
    const res = await bffPost(
      new Request('http://localhost:3000/api/bff/applications/a1/booking/approve', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'idempotency-key': 'key-1', authorization: 'Bearer spoofed' },
        body: '{"a":1}',
      }),
      { params: Promise.resolve({ path: ['applications', 'a1', 'booking', 'approve'] }) },
    );
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit & { headers: Record<string, string> }];
    expect(url).toBe('http://localhost:3001/applications/a1/booking/approve');
    expect(init.headers.Authorization).toBe('Bearer jwt-123'); // the cookie wins over anything the browser sent
    expect(init.headers['Idempotency-Key']).toBe('key-1');
    expect(init.body).toBe('{"a":1}');
    expect(res.status).toBe(403);
    expect(await res.text()).toBe('{"detail":"Not allowed"}');
    expect(res.headers.get('content-type')).toBe('application/problem+json');
  });

  it('sends no Authorization header without a session and keeps the query string', async () => {
    jar.get.mockReturnValue(undefined);
    const fetchMock = vi.fn(async () => new Response('[]', { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    await bffGet(new Request('http://localhost:3000/api/bff/applications?x=1'), {
      params: Promise.resolve({ path: ['applications'] }),
    });
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, { headers: Record<string, string> }];
    expect(url).toBe('http://localhost:3001/applications?x=1');
    expect(init.headers.Authorization).toBeUndefined();
  });
});

describe('role homes and current user', () => {
  it('each role lands on its home screen', () => {
    expect(homeFor('loan_officer')).toBe('/applications');
    expect(homeFor('approver')).toBe('/applications');
    expect(homeFor('loan_ops')).toBe('/booking');
    expect(homeFor('loan_ops_supervisor')).toBe('/booking');
  });

  it('there is no current user without a token or when the API refuses it', async () => {
    expect(await fetchCurrentUser(undefined)).toBeNull();
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 401 })));
    expect(await fetchCurrentUser('expired')).toBeNull();
  });
});
