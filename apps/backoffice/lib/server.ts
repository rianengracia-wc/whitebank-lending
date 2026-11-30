import type { Role, UserDto } from '@whitebank/core/shared';

export const SESSION_COOKIE = 'wb_session';

const APP_ENVS = ['develop', 'staging'];

/** The first missing or invalid setting name in production mode, else null. Names only, never values. */
export function consoleEnvProblem(env: Record<string, string | undefined>): string | null {
  if (env.NODE_ENV !== 'production') return null;
  if (!env.APP_ENV || !APP_ENVS.includes(env.APP_ENV)) return 'APP_ENV';
  return env.API_BASE_URL ? null : 'API_BASE_URL';
}

/** Server-only; develop outside production when unset. */
export function appEnv(): string {
  return process.env.APP_ENV || 'develop';
}

export function apiBaseUrl(): string {
  const url = process.env.API_BASE_URL;
  if (!url && process.env.NODE_ENV === 'production') throw new Error('API_BASE_URL is not set');
  return (url || 'http://localhost:3001').replace(/\/$/, '');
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
