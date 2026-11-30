import { randomUUID } from 'node:crypto';
import { DataSource } from 'typeorm';
import type { AuthUser } from '@whitebank/core';
import { createDataSource } from '../data-source';
import { SEED_IDS, TENANT_ID } from '../seed-data';
import * as testing from '../test-support';
import { ReferralService } from './referral.service';

const PAOLO: AuthUser = { id: SEED_IDS.paolo, username: 'paolo', role: 'loan_officer' };
const RINA: AuthUser = { id: SEED_IDS.rina, username: 'rina', role: 'approver' };

describe('ReferralService paging (AC-S14A-09)', () => {
  let ds: DataSource;
  let service: ReferralService;

  beforeAll(async () => {
    if (!process.env.DATABASE_URL) return;
    ds = createDataSource(process.env.DATABASE_URL);
    await ds.initialize();
    service = new ReferralService(ds, { expireDue: async () => undefined } as never);
  });
  afterAll(async () => {
    if (ds?.isInitialized) await ds.destroy();
  });

  const applicant = async () => {
    const id = randomUUID();
    await ds.query(`INSERT INTO applicants (id, tenant_id, name, customer_id) VALUES ($1,$2,'Paging Applicant',$3)`, [id, TENANT_ID, SEED_IDS.mariaCustomer]);
    return id;
  };
  const make = async (status: 'Referred' | 'Recommended') => testing.createApplicationInStatus(ds, { status, applicantId: await applicant() });
  /** case_history is append-only; a test moves its times by switching the guard off for one transaction. */
  const withHistoryOpen = (fn: (q: (sql: string, args?: unknown[]) => Promise<unknown>) => Promise<void>) =>
    ds.transaction(async (m) => {
      await m.query(`ALTER TABLE case_history DISABLE TRIGGER case_history_append_only`);
      await fn((sql, args) => m.query(sql, args));
      await m.query(`ALTER TABLE case_history ENABLE TRIGGER case_history_append_only`);
    });
  const walk = async <T>(size: number, page: (w: { limit: number; offset: number }) => Promise<{ rows: T[]; total: number }>, total: number) => {
    const all: T[] = [];
    for (let offset = 0; offset < total + size; offset += size) {
      const res = await page({ limit: size, offset });
      expect(res.total).toBe(total);
      expect(res.rows.length).toBeLessThanOrEqual(size);
      all.push(...res.rows);
    }
    return all;
  };

  testing.itWithDb('AC-S14A-09 the referral queue is oldest-referred first, ties by id, a case with no Referred entry first, across pages', async () => {
    await testing.resetAndSeed(ds);
    const [none, tied1, tied2, tied3, older, newer] = [await make('Referred'), await make('Referred'), await make('Referred'), await make('Referred'), await make('Referred'), await make('Referred')];
    await withHistoryOpen(async (q) => {
      await q(`UPDATE case_history SET created_at = $1 WHERE application_id = ANY($2) AND to_status = 'Referred'`, ['2030-01-01T00:00:00Z', [tied1, tied2, tied3]]);
      await q(`UPDATE case_history SET created_at = $1 WHERE application_id = $2 AND to_status = 'Referred'`, ['2029-01-01T00:00:00Z', older]);
      await q(`UPDATE case_history SET created_at = $1 WHERE application_id = $2 AND to_status = 'Referred'`, ['2031-01-01T00:00:00Z', newer]);
      await q(`DELETE FROM case_history WHERE application_id = $1 AND to_status = 'Referred'`, [none]);
    });
    const expected = [none, older, ...[tied1, tied2, tied3].sort(), newer];

    const whole = await service.referralQueue(PAOLO);
    expect(whole.map((r) => r.applicationId)).toEqual(expected);
    for (const size of [1, 2, 4]) {
      const rows = await walk(size, (w) => service.referralQueuePage(PAOLO, w), expected.length);
      expect(rows.map((r) => r.applicationId)).toEqual(expected);
    }
    // each page row is built from its own id: the referral time of a row matches the history it came from
    const page = await service.referralQueuePage(PAOLO, { limit: 2, offset: 1 });
    expect(page.rows.map((r) => r.referredAt)).toEqual(['2029-01-01T00:00:00.000Z', '2030-01-01T00:00:00.000Z']);
    const past = await service.referralQueuePage(PAOLO, { limit: 5, offset: 100 });
    expect(past).toEqual({ rows: [], total: expected.length });
  });

  testing.itWithDb('AC-S14A-09 the approval queue is newest-updated first, ties by id descending, across pages', async () => {
    await testing.resetAndSeed(ds);
    const [tied1, tied2, tied3, older, newer] = [await make('Recommended'), await make('Recommended'), await make('Recommended'), await make('Recommended'), await make('Recommended')];
    await ds.query(`UPDATE applications SET updated_at = $1 WHERE id = ANY($2)`, ['2030-01-01T00:00:00Z', [tied1, tied2, tied3]]);
    await ds.query(`UPDATE applications SET updated_at = $1 WHERE id = $2`, ['2029-01-01T00:00:00Z', older]);
    await ds.query(`UPDATE applications SET updated_at = $1 WHERE id = $2`, ['2031-01-01T00:00:00Z', newer]);
    const expected = [newer, ...[tied1, tied2, tied3].sort().reverse(), older];

    expect((await service.approvalQueue(RINA)).map((r) => r.applicationId)).toEqual(expected);
    for (const size of [1, 2, 4]) {
      const rows = await walk(size, (w) => service.approvalQueuePage(RINA, w), expected.length);
      expect(rows.map((r) => r.applicationId)).toEqual(expected);
    }
    expect(await service.approvalQueuePage(RINA, { limit: 5, offset: 100 })).toEqual({ rows: [], total: expected.length });
  });
});
