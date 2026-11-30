import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import type { UserDto } from '@whitebank/core/shared';
import { SESSION_COOKIE, fetchCurrentUser } from '../server';

export async function getCurrentUser(): Promise<UserDto | null> {
  return fetchCurrentUser((await cookies()).get(SESSION_COOKIE)?.value);
}

/** For protected pages: an expired or refused token sends the user to sign-in. */
export async function requireUser(): Promise<UserDto> {
  const user = await getCurrentUser();
  if (!user) redirect('/login');
  return user;
}
