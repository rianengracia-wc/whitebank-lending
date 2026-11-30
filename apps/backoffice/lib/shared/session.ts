import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { can, type UserDto } from '@whitebank/core/shared';
import { SESSION_COOKIE, fetchCurrentUser, homeFor } from '../server';

export async function getCurrentUser(): Promise<UserDto | null> {
  return fetchCurrentUser((await cookies()).get(SESSION_COOKIE)?.value);
}

/** For protected pages: an expired or refused token sends the user to sign-in. */
export async function requireUser(): Promise<UserDto> {
  const user = await getCurrentUser();
  if (!user) redirect('/login');
  return user;
}

/** For a role-specific page: a signed-in user whose role has none of the actions goes to their own home screen, not to a 403 alert (cosmetic; the API still enforces). */
export async function requireAction(...actions: Parameters<typeof can>[1][]): Promise<UserDto> {
  const user = await requireUser();
  if (!actions.some((a) => can(user.role, a))) redirect(homeFor(user.role));
  return user;
}
