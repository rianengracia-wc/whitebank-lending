import type { EntityManager } from 'typeorm';
import { DEFAULT_TENANT_SETTINGS, tenantDate } from '@whitebank/core';
import { TENANT_ID } from '../../seed-data';

/** Today's calendar date in Asia/Manila (YYYY-MM-DD). Kept for the tests that fix the Manila boundary. */
export function manilaDate(now: Date = new Date()): string {
  return tenantDate(now, 'Asia/Manila');
}

/**
 * Today's calendar date in the tenant's time zone, from its active settings (Asia/Manila for WhiteBank). Business dates
 * such as an applicant's age follow it (LND-PLT-003). An unreadable zone falls back to the default rather than failing a decision.
 */
export async function tenantToday(m: EntityManager, now: Date = new Date()): Promise<string> {
  const [row] = await m.query(
    `SELECT time_zone FROM tenant_settings WHERE tenant_id = $1 AND active ORDER BY version DESC LIMIT 1`,
    [TENANT_ID],
  );
  try {
    return tenantDate(now, row?.time_zone ?? DEFAULT_TENANT_SETTINGS.timeZone);
  } catch {
    return tenantDate(now, DEFAULT_TENANT_SETTINGS.timeZone);
  }
}