import { In, type EntityManager } from 'typeorm';
import { SYSTEM_REASON_CODES, type ReasonCodeEntry } from '@whitebank/core';
import { IncomeCheckEntity } from '../entities';

/**
 * The triggers raised after the decision, per application (S5b). Derived, never stored: a case has RF_INCOME_MISMATCH
 * when at least one of its income checks is a mismatch, and a later matching version does not clear it (A-S5B-3).
 */
export async function raisedTriggersFor(m: EntityManager, applicationIds: string[]): Promise<Map<string, ReasonCodeEntry[]>> {
  const out = new Map<string, ReasonCodeEntry[]>();
  if (applicationIds.length === 0) return out;
  const rows = await m.find(IncomeCheckEntity, { where: { applicationId: In(applicationIds), outcome: 'mismatch' }, select: { applicationId: true } });
  for (const r of rows) out.set(r.applicationId, [{ code: 'RF_INCOME_MISMATCH', ...SYSTEM_REASON_CODES.RF_INCOME_MISMATCH }]);
  return out;
}
