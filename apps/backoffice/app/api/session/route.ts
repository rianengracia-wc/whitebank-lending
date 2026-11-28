import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import type { LoginResponse } from '@whitebank/core/shared';
import { SESSION_COOKIE, apiBaseUrl } from '../../../lib/server';

const EIGHT_HOURS = 8 * 60 * 60; // matches the API token lifetime

/** Signs in through the API and keeps the token in an httpOnly cookie, never in the page. */
export async function POST(request: Request) {
  const body = await request.text();
  let res: Response;
  try {
    res = await fetch(`${apiBaseUrl()}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body,
    });
  } catch {
    return NextResponse.json({ detail: 'The service is not reachable. Try again.' }, { status: 502 });
  }
  if (!res.ok) {
    // Pass only the status and the API's generic detail through; the token never exists on this path.
    const problem = (await res.json().catch(() => ({}))) as { detail?: string };
    return NextResponse.json({ detail: problem.detail ?? 'Sign-in failed.' }, { status: res.status });
  }
  const { token, user } = (await res.json()) as LoginResponse;
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: EIGHT_HOURS,
  });
  return NextResponse.json({ user });
}

export async function DELETE() {
  (await cookies()).delete(SESSION_COOKIE);
  return new NextResponse(null, { status: 204 });
}
