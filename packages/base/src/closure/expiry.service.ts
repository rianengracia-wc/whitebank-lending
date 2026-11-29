import { Inject, Injectable } from '@nestjs/common';
import { DataSource, In } from 'typeorm';
import { DEFAULT_OFFER_VALIDITY_DAYS, type RuleSetConfig } from '@whitebank/core';
import { RuleSetVersionEntity } from '../entities';
import { HISTORY_SERVICE, type IHistoryService } from '../history';
import { CLOCK, type Clock } from './clock';

export const EXPIRY_REASON = 'Offer validity elapsed';

interface Expired {
  id: string;
  tenant_id: string;
  from_status: 'Auto-approved' | 'Approved';
  offer_expires_at: Date;
  ruleset_version_id: string;
}

/**
 * Moves every unaccepted offer past its expiry time to Expired, one system history entry per case (LND-WF-012).
 * There is no scheduler: the reads and actions that depend on a case's status call this first (A56).
 */
@Injectable()
export class ExpiryService {
  constructor(
    @Inject(DataSource) private readonly dataSource: DataSource,
    @Inject(HISTORY_SERVICE) private readonly history: IHistoryService,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  /** The sweep's notion of now, so a caller can compare an expiry time inside its own transaction. */
  now(): Date {
    return this.clock.now();
  }

  // shortcut: a sweep over the partial index on every read (GETs write), no scheduler; add a job and drop the read-time call when one exists.
  // Known limit: if the sweep throws, every read that calls it answers 500 until the cause is fixed; it is idempotent, so the next call retries.
  async expireDue(): Promise<void> {
    const now = this.clock.now();
    await this.dataSource.transaction(async (m) => {
      // FOR UPDATE makes a concurrent sweep wait, then find the rows already Expired, so each case gets one entry.
      const res = await m.query(
        `WITH due AS (
           SELECT id, status FROM applications
            WHERE status IN ('Auto-approved', 'Approved') AND offer_expires_at <= $1
            ORDER BY id FOR UPDATE)
         UPDATE applications a SET status = 'Expired', closed_reason = $2, closed_at = $1, updated_at = $1
           FROM due WHERE a.id = due.id
         RETURNING a.id, a.tenant_id, due.status AS from_status, a.offer_expires_at, a.ruleset_version_id`,
        [now, EXPIRY_REASON],
      );
      const rows: Expired[] = Array.isArray(res[0]) ? res[0] : res; // the pg driver answers [rows, count] for UPDATE
      if (rows.length === 0) return;
      const sets = new Map((await m.findBy(RuleSetVersionEntity, { id: In([...new Set(rows.map((r) => r.ruleset_version_id))]) })).map((r) => [r.id, r.config as RuleSetConfig]));
      for (const r of rows) {
        await this.history.append(m, {
          tenantId: r.tenant_id,
          applicationId: r.id,
          actor: { type: 'system', name: 'system' },
          action: 'Offer expired',
          fromStatus: r.from_status,
          toStatus: 'Expired',
          note: { expiredAt: r.offer_expires_at.toISOString(), validityDays: sets.get(r.ruleset_version_id)?.offerValidityDays ?? DEFAULT_OFFER_VALIDITY_DAYS },
        });
      }
    });
  }
}
