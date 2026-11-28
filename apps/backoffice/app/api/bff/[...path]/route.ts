import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { SESSION_COOKIE, apiBaseUrl } from '../../../../lib/server';

/** Forwards to the API with the bearer token from the cookie; status and body pass through unchanged. */
async function forward(request: Request, { params }: { params: Promise<{ path: string[] }> }) {
  const { path } = await params;
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  const url = new URL(request.url);
  const headers: Record<string, string> = {};
  const contentType = request.headers.get('content-type');
  if (contentType) headers['Content-Type'] = contentType;
  const key = request.headers.get('idempotency-key');
  if (key) headers['Idempotency-Key'] = key;
  if (token) headers.Authorization = `Bearer ${token}`;

  const hasBody = request.method !== 'GET' && request.method !== 'HEAD';
  let res: Response;
  try {
    res = await fetch(`${apiBaseUrl()}/${path.join('/')}${url.search}`, {
      method: request.method,
      headers,
      body: hasBody ? await request.text() : undefined,
      cache: 'no-store',
    });
  } catch {
    return NextResponse.json(
      { type: 'about:blank', title: 'Bad Gateway', status: 502, detail: 'The service is not reachable. Try again.', instance: url.pathname },
      { status: 502, headers: { 'Content-Type': 'application/problem+json' } },
    );
  }
  return new NextResponse(res.status === 204 ? null : await res.text(), {
    status: res.status,
    headers: { 'Content-Type': res.headers.get('content-type') ?? 'application/json' },
  });
}

export { forward as GET, forward as POST, forward as PUT, forward as PATCH, forward as DELETE };
