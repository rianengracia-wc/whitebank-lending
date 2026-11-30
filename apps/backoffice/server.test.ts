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

  const call = (method: 'GET' | 'POST', path: string[], headers: Record<string, string> = {}) =>
    (method === 'GET' ? bffGet : bffPost)(
      new Request(`http://localhost:3000/api/bff/${path.join('/')}`, { method, headers }),
      { params: Promise.resolve({ path }) },
    );

  it('only forwards the routes the screens use; everything else is a problem+json 404 or 405 and never reaches the API', async () => {
    const fetchMock = vi.fn(async () => new Response('{}', { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    for (const path of [['auth', 'login'], ['auth', 'me'], ['health'], ['applications', 'a1', 'x'], ['applications', '..', 'booking']]) {
      const res = await call('GET', path);
      expect(res.status).toBe(404);
      expect(res.headers.get('content-type')).toBe('application/problem+json');
    }
    expect((await call('POST', ['auth', 'login'])).status).toBe(404);
    expect((await call('GET', ['applications', 'a1', 'booking', 'approve'])).status).toBe(404);
    const put = await bffPost(new Request('http://localhost:3000/api/bff/applications', { method: 'PUT' }), { params: Promise.resolve({ path: ['applications'] }) });
    expect(put.status).toBe(404); // PUT is allowed for the rule-set draft only (S9a), so any other PUT path is not found
    const patch = await bffPost(new Request('http://localhost:3000/api/bff/applications', { method: 'PATCH' }), { params: Promise.resolve({ path: ['applications'] }) });
    expect(patch.status).toBe(405);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('AC-F2-04 forwards the S2 routes: the queues, the recommendation, the approval, the decline, the override reasons and the tenant config', async () => {
    const fetchMock = vi.fn(async () => new Response('{}', { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    for (const path of [['queues', 'referral'], ['queues', 'approval'], ['override-reasons'], ['tenant-config'], ['applications', 'a1', 'recommendation']])
      expect((await call('GET', path)).status).toBe(200);
    for (const path of [['applications', 'a1', 'recommendation'], ['applications', 'a1', 'approval'], ['applications', 'a1', 'decline']])
      expect((await call('POST', path)).status).toBe(200);
    // near misses are still refused and never reach the API
    fetchMock.mockClear();
    for (const path of [['queues'], ['queues', 'other'], ['tenant-config', 'x'], ['applications', 'a1', 'approve']]) expect((await call('GET', path)).status).toBe(404);
    expect((await call('POST', ['queues', 'referral'])).status).toBe(404);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('AC-HOL-04 forwards GET /holiday-calendar only; near misses and writes never reach the API', async () => {
    const fetchMock = vi.fn(async () => new Response('{}', { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    expect((await call('GET', ['holiday-calendar'])).status).toBe(200);
    fetchMock.mockClear();
    expect((await call('GET', ['holiday-calendar', 'x'])).status).toBe(404);
    expect((await call('POST', ['holiday-calendar'])).status).toBe(404);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('AC-S2B-20 forwards the withdraw and cancel routes with POST only; near misses never reach the API', async () => {
    const fetchMock = vi.fn(async () => new Response('{}', { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    for (const path of [['applications', 'a1', 'withdraw'], ['applications', 'a1', 'cancel']]) expect((await call('POST', path)).status).toBe(200);
    fetchMock.mockClear();
    for (const path of [['applications', 'a1', 'withdraw'], ['applications', 'a1', 'cancel']]) expect((await call('GET', path)).status).toBe(404);
    for (const path of [['applications', 'withdraw'], ['applications', 'a1', 'withdraw', 'x'], ['queues', 'cancel']]) expect((await call('POST', path)).status).toBe(404);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  describe('AC-S12A-08 the simulator switch routes', () => {
    const send = (method: string, path: string[], headers: Record<string, string> = {}) =>
      bffPost(new Request(`http://localhost:3000/api/bff/${path.join('/')}`, { method, headers, body: method === 'GET' || method === 'DELETE' ? undefined : '{"mode":"outage","times":3}' }), { params: Promise.resolve({ path }) });

    it('forwards GET dev/simulators and PUT dev/simulators/<name> with the token and the body, and passes the answer through', async () => {
      jar.get.mockReturnValue({ value: 'tok' });
      const fetchMock = vi.fn(async () => new Response('{"mode":"outage","remaining":3}', { status: 200 }));
      vi.stubGlobal('fetch', fetchMock);
      expect((await call('GET', ['dev', 'simulators'])).status).toBe(200);
      const res = await send('PUT', ['dev', 'simulators', 'core'], { origin: 'http://localhost:3000' });
      expect(res.status).toBe(200);
      expect(await res.json()).toEqual({ mode: 'outage', remaining: 3 });
      const [url, init] = fetchMock.mock.calls.at(-1) as unknown as [string, { method: string; body: string; headers: Record<string, string> }];
      expect(url).toMatch(/\/dev\/simulators\/core$/);
      expect(init).toMatchObject({ method: 'PUT', body: '{"mode":"outage","times":3}', headers: { Authorization: 'Bearer tok' } });
    });

    it('refuses a cross-site PUT with 403 and every near miss with 404 or 405, and never reaches the API', async () => {
      const fetchMock = vi.fn(async () => new Response('{}', { status: 200 }));
      vi.stubGlobal('fetch', fetchMock);
      expect((await send('PUT', ['dev', 'simulators', 'core'], { origin: 'http://evil.example' })).status).toBe(403);
      expect((await call('GET', ['dev', 'simulators', 'core'])).status).toBe(404);
      for (const path of [['dev', 'simulators'], ['dev', 'simulators', 'core', 'x'], ['dev', 'simulators', 'nope']]) expect((await send('PUT', path)).status).toBe(404);
      expect((await send('POST', ['dev', 'simulators', 'core'])).status).toBe(404);
      expect((await send('POST', ['dev', 'simulators'])).status).toBe(404);
      expect((await send('DELETE', ['dev', 'simulators', 'core'])).status).toBe(405);
      expect(fetchMock).not.toHaveBeenCalled();
    });
  });

  it('AC-S3-33 forwards the S3 routes: the failed-booking and Compliance queues, the compliance detail and the retry', async () => {
    const fetchMock = vi.fn(async () => new Response('{}', { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    for (const path of [['queues', 'booking-failed'], ['queues', 'compliance'], ['applications', 'a1', 'compliance']]) expect((await call('GET', path)).status).toBe(200);
    expect((await call('POST', ['applications', 'a1', 'booking', 'retry'])).status).toBe(200);
    fetchMock.mockClear();
    // near misses are refused and never reach the API (the simulator switches are AC-S12A-08)
    for (const path of [['queues', 'booking-failed', 'x'], ['applications', 'a1', 'compliance', 'x']]) expect((await call('GET', path)).status).toBe(404);
    expect((await call('POST', ['queues', 'booking-failed'])).status).toBe(404);
    expect((await call('GET', ['queues', 'booking-reconciliation'])).status).toBe(200); // AC-S6C-16
    fetchMock.mockClear();
    expect((await call('POST', ['queues', 'booking-reconciliation'])).status).toBe(404);
    expect((await call('GET', ['queues', 'booking-reconciliation', 'x'])).status).toBe(404);
    expect((await call('GET', ['applications', 'a1', 'booking', 'retry'])).status).toBe(404);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('AC-S5A-22 forwards the document routes and refuses near misses', async () => {
    const fetchMock = vi.fn(async () => new Response('{}', { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    for (const path of [['applications', 'a1', 'documents'], ['applications', 'a1', 'documents', 'v1', 'content']]) expect((await call('GET', path)).status).toBe(200);
    for (const path of [['applications', 'a1', 'documents'], ['applications', 'a1', 'documents', 'v1', 'review']]) expect((await call('POST', path)).status).toBe(200);
    fetchMock.mockClear();
    for (const path of [['applications', 'a1', 'documents', 'v1'], ['applications', 'a1', 'documents', 'v1', 'content', 'x'], ['applications', 'a1', 'documents', 'v1', 'review']])
      expect((await call('GET', path)).status).toBe(404);
    for (const path of [['applications', 'a1', 'documents', 'v1', 'content'], ['applications', 'a1', 'documents', 'v1']]) expect((await call('POST', path)).status).toBe(404);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('AC-S14A-10 forwards the paging query and returns X-Total-Count', async () => {
    jar.get.mockReturnValue({ value: 'jwt-123' });
    const fetchMock = vi.fn(async () => new Response('[]', { status: 200, headers: { 'X-Total-Count': '130', 'content-type': 'application/json' } }));
    vi.stubGlobal('fetch', fetchMock);
    const res = await bffGet(new Request('http://localhost:3000/api/bff/applications?status=Booked&limit=25&offset=25'), { params: Promise.resolve({ path: ['applications'] }) });
    expect((fetchMock.mock.calls[0] as unknown as [string])[0]).toBe('http://localhost:3001/applications?status=Booked&limit=25&offset=25');
    expect(res.headers.get('x-total-count')).toBe('130');
  });

  it('AC-S14A-10 does not invent X-Total-Count when the API sends none', async () => {
    jar.get.mockReturnValue({ value: 'jwt-123' });
    vi.stubGlobal('fetch', vi.fn(async () => new Response('[]', { status: 200 })));
    const res = await bffGet(new Request('http://localhost:3000/api/bff/applications'), { params: Promise.resolve({ path: ['applications'] }) });
    expect(res.headers.get('x-total-count')).toBeNull();
  });

  it('AC-S14A-10 forwards every paged route and still refuses near misses', async () => {
    const fetchMock = vi.fn(async () => new Response('[]', { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    const paged = [['applications'], ['queues', 'referral'], ['queues', 'approval'], ['queues', 'booking-failed'], ['queues', 'compliance'], ['consent-records'], ['collections', 'queue'], ['rulesets', 'change-log'], ['dev', 'booked-loans']];
    for (const path of paged) expect((await call('GET', path)).status).toBe(200);
    fetchMock.mockClear();
    for (const path of [['applications', 'x', 'y', 'z'], ['queues', 'referral', 'x'], ['collections', 'queue', 'x'], ['rulesets', 'change-log', 'x', 'y'], ['dev', 'booked-loans', 'a', 'b']]) expect((await call('GET', path)).status).toBe(404);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('AC-S10B-23 forwards the consent routes and refuses near misses', async () => {
    const fetchMock = vi.fn(async () => new Response('{}', { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    for (const path of [['applications', 'a1', 'consents'], ['consent-records']]) expect((await call('GET', path)).status).toBe(200);
    for (const path of [['applications', 'a1', 'consents', 'credit_check', 'grant'], ['applications', 'a1', 'consents', 'marketing', 'revoke']]) expect((await call('POST', path)).status).toBe(200);
    fetchMock.mockClear();
    for (const path of [['applications', 'a1', 'consents', 'credit_check'], ['consent-records', 'x']]) expect((await call('GET', path)).status).toBe(404);
    for (const path of [['applications', 'a1', 'consents'], ['applications', 'a1', 'consents', 'Credit-Check', 'grant'], ['consent-records']]) expect((await call('POST', path)).status).toBe(404);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('AC-S9A-17 forwards the rule-set routes and nothing near them', async () => {
    const fetchMock = vi.fn(async () => new Response('{}', { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    const put = (path: string[]) => bffPost(new Request(`http://localhost:3000/api/bff/${path.join('/')}`, { method: 'PUT' }), { params: Promise.resolve({ path }) });
    for (const path of [['rulesets'], ['rulesets', 'r1'], ['rulesets', 'change-log'], ['rulesets', 'approvers']]) expect((await call('GET', path)).status).toBe(200);
    for (const verb of ['submit', 'approve', 'reject', 'rollback', 'test-run']) expect((await call('POST', ['rulesets', 'r1', verb])).status).toBe(200);
    expect((await call('POST', ['rulesets'])).status).toBe(200);
    expect((await put(['rulesets', 'r1'])).status).toBe(200);
    fetchMock.mockClear();
    for (const path of [['rulesets', 'r1', 'x'], ['rulesets', 'r1', 'approve']]) expect((await call('GET', path)).status).toBe(404);
    expect((await call('POST', ['rulesets', 'r1', 'delete'])).status).toBe(404);
    expect((await call('GET', ['rulesets', 'r1', 'test-run'])).status).toBe(404);
    expect((await put(['rulesets'])).status).toBe(404);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('AC-S8A-22 forwards the collections routes with the right methods, and refuses near misses without reaching the API', async () => {
    const fetchMock = vi.fn(async () => new Response('{}', { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    for (const path of [['collections', 'overview'], ['collections', 'queue'], ['collections', 'cases', 'c1']]) expect((await call('GET', path)).status).toBe(200);
    for (const path of [['collections', 'feed', 'load'], ['collections', 'cases', 'c1', 'contacts']]) expect((await call('POST', path)).status).toBe(200);
    fetchMock.mockClear();
    for (const path of [['collections', 'feed', 'load'], ['collections', 'cases', 'c1', 'contacts']]) expect((await call('GET', path)).status).toBe(404);
    for (const path of [['collections', 'overview'], ['collections', 'cases', 'c1'], ['collections', 'cases', 'c1', 'delete'], ['collections', 'cases']]) expect((await call('POST', path)).status).toBe(404);
    const put = (path: string[]) => bffPost(new Request(`http://localhost:3000/api/bff/${path.join('/')}`, { method: 'PUT' }), { params: Promise.resolve({ path }) });
    expect((await put(['collections', 'cases', 'c1'])).status).toBe(404);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('AC-S8B-16 forwards the two booked-loan demo routes with the right methods, and refuses near misses', async () => {
    const fetchMock = vi.fn(async () => new Response('{}', { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    expect((await call('GET', ['dev', 'booked-loans'])).status).toBe(200);
    expect((await call('POST', ['dev', 'booked-loans', 'SIM-1234567890', 'missed-installments'])).status).toBe(200);
    fetchMock.mockClear();
    expect((await call('POST', ['dev', 'booked-loans'])).status).toBe(404);
    expect((await call('GET', ['dev', 'booked-loans', 'SIM-1234567890', 'missed-installments'])).status).toBe(404);
    expect((await call('GET', ['dev', 'booked-loans', 'SIM-1234567890'])).status).toBe(404);
    expect((await call('POST', ['dev', 'booked-loans', 'SIM-1234567890', 'missed-installments', 'x'])).status).toBe(404);
    const del = (path: string[]) => bffPost(new Request(`http://localhost:3000/api/bff/${path.join('/')}`, { method: 'DELETE' }), { params: Promise.resolve({ path }) });
    expect((await del(['dev', 'booked-loans', 'SIM-1234567890', 'missed-installments'])).status).toBe(405);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('forwards the read routes and the case actions', async () => {
    const fetchMock = vi.fn(async () => new Response('{}', { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    for (const path of [['applicants'], ['products'], ['applications'], ['applications', 'a1'], ['applications', 'a1', 'history'], ['applications', 'a1', 'decision'], ['applications', 'a1', 'loan']])
      expect((await call('GET', path)).status).toBe(200);
    for (const path of [['applications'], ['applications', 'a1', 'decision', 'replay'], ['applications', 'a1', 'accept-offer'], ['applications', 'a1', 'booking']])
      expect((await call('POST', path)).status).toBe(200);
  });

  it('refuses a POST from another origin', async () => {
    const fetchMock = vi.fn(async () => new Response('{}', { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    const res = await call('POST', ['applications', 'a1', 'booking', 'approve'], { origin: 'https://evil.example' });
    expect(res.status).toBe(403);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('role homes and current user', () => {
  it('each role lands on its home screen', () => {
    expect(homeFor('loan_officer')).toBe('/applications');
    expect(homeFor('approver')).toBe('/approvals');
    expect(homeFor('loan_ops')).toBe('/booking');
    expect(homeFor('loan_ops_supervisor')).toBe('/booking');
    expect(homeFor('credit_risk_manager')).toBe('/rulesets');
    expect(homeFor('tenant_admin')).toBe('/rulesets');
  });

  it('there is no current user without a token or when the API refuses it', async () => {
    expect(await fetchCurrentUser(undefined)).toBeNull();
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 401 })));
    expect(await fetchCurrentUser('expired')).toBeNull();
  });
});
