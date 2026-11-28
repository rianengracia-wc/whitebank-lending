import { NextResponse, type NextRequest } from 'next/server';
import { SESSION_COOKIE } from './lib/server';

/** Next 16 name for middleware. Sends unsigned users to sign-in; the API still checks every token. */
export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const open = pathname === '/login' || pathname === '/api/session';
  if (!open && !request.cookies.get(SESSION_COOKIE)?.value) {
    return NextResponse.redirect(new URL('/login', request.url));
  }
  return NextResponse.next();
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
};
