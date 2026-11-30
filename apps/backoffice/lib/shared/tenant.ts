import { cache } from 'react';
import { cookies } from 'next/headers';
import { DEFAULT_TENANT_SETTINGS, type TenantSettingsDto } from '@whitebank/core/shared';
import { SESSION_COOKIE, apiBaseUrl } from '../server';
import { resolveTenantSettings } from '@whitebank/core/shared';

/**
 * The tenant settings for this session. No token, an unreachable API or an invalid record gives the built-in default.
 * Fetched with no-store (the layout is already per-request because of the cookie) so a settings change shows on the
 * next page load; the call is small and deduplicated per request by `getTenantSettings`.
 */
export async function fetchTenantSettings(token: string | undefined): Promise<TenantSettingsDto> {
  if (!token) return DEFAULT_TENANT_SETTINGS;
  try {
    const res = await fetch(`${apiBaseUrl()}/tenant-config`, { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' });
    return res.ok ? resolveTenantSettings((await res.json()) as TenantSettingsDto) : DEFAULT_TENANT_SETTINGS;
  } catch {
    return DEFAULT_TENANT_SETTINGS;
  }
}

export const getTenantSettings = cache(async () => fetchTenantSettings((await cookies()).get(SESSION_COOKIE)?.value));

/** The theme as CSS variables for <html style>; globals.css keeps only the defaults. */
export function themeVars(s: TenantSettingsDto): Record<string, string> {
  return {
    '--color-primary': s.theme.primary,
    '--color-accent': s.theme.accent,
    '--color-accent-ink': s.theme.accentInk,
    '--color-sidebar': s.theme.sidebar,
    '--color-ring': s.theme.ring,
  };
}
