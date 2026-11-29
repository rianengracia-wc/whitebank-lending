import type { Role, UserDto } from '@whitebank/core/shared';

export const SESSION_COOKIE = 'wb_session';

export function apiBaseUrl(): string {
  return (process.env.API_BASE_URL ?? 'http://localhost:3001').replace(/\/$/, '');
}

/** Home screen by role (staff-workspace: each role lands on its home). */
export function homeFor(role: Role): string {
  if (role === 'approver') return '/approvals';
  if (role === 'compliance') return '/compliance';
  if (role === 'demo_operator') return '/demo';
  if (role === 'credit_risk_manager' || role === 'tenant_admin') return '/rulesets';
  if (role === 'collections') return '/collections';
  return role === 'loan_officer' ? '/applications' : '/booking';
}

/** Reads the signed-in user from the API with the session token; null when there is none or it is refused. */
export async function fetchCurrentUser(token: string | undefined): Promise<UserDto | null> {
  if (!token) return null;
  try {
    const res = await fetch(`${apiBaseUrl()}/auth/me`, {
      headers: { Authorization: `Bearer ${token}` },
      cache: 'no-store',
    });
    return res.ok ? ((await res.json()) as UserDto) : null;
  } catch {
    return null;
  }
}
