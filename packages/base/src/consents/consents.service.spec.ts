import { DataSource } from 'typeorm';
import type { AuthUser } from '@whitebank/core';
import { ComplianceService } from '../compliance/compliance.service';
import { createDataSource } from '../data-source';
import { CaseHistoryEntity, ConsentEventEntity } from '../entities';
import { HistoryService } from '../history/history.service';
import type { IHistoryService } from '../history';
import { SEED_IDS } from '../seed-data';
import * as testing from '../test-support';
import { ConsentsService } from './consents.service';

const paolo: AuthUser = { id: SEED_IDS.paolo, username: 'paolo', role: 'loan_officer' };

describe('ConsentsService', () => {
  let ds: DataSource;
  let history: HistoryService;

  beforeAll(async () => {
    if (!process.env.DATABASE_URL) return;
    ds = createDataSource(process.env.DATABASE_URL);
    await ds.initialize();
    await testing.resetAndSeed(ds);
    history = new HistoryService(ds.getRepository(CaseHistoryEntity));
  });
  afterAll(async () => {
    if (ds?.isInitialized) await ds.destroy();
  });

  /** A history service whose write fails, as a database error would (the change must then roll back with it). */
  const failing: IHistoryService = { append: async () => Promise.reject(new Error('history write failed')), list: async () => [] };
  const serviceWith = (h: IHistoryService) => new ConsentsService(ds, h, {} as never, new ComplianceService(ds, h));
  const events = (id: string) => ds.manager.countBy(ConsentEventEntity, { applicationId: id });

  testing.itWithDb('AC-S10B-15 a revocation whose history entry cannot be written leaves the consent active and stores no event', async () => {
    const id = await testing.createApplicationInStatus(ds, { status: 'Auto-approved' });
    await expect(serviceWith(failing).revoke(paolo, id, 'credit_check', 'borrower withdrew at branch')).rejects.toThrow('history write failed');
    expect(await events(id)).toBe(0);
    const entries = await ds.manager.countBy(CaseHistoryEntity, { applicationId: id, action: 'revoke_consent' });
    expect(entries).toBe(0);
  });

  testing.itWithDb('AC-S10B-15 a grant whose history entry cannot be written stores no event', async () => {
    const id = await testing.createApplicationInStatus(ds, { status: 'Auto-approved' });
    await expect(serviceWith(failing).grant(paolo, id, 'marketing')).rejects.toThrow('history write failed');
    expect(await events(id)).toBe(0);
  });

  testing.itWithDb('AC-S10B-15 a successful consent change always has exactly one matching history entry', async () => {
    const id = await testing.createApplicationInStatus(ds, { status: 'Auto-approved' });
    const service = serviceWith(history);
    // The view needs ApplicationsService for visibility; the write path does not, and returns the built view.
    const view = await service.revoke(paolo, id, 'data_processing', 'borrower withdrew at branch');
    expect(view.consents.find((c) => c.type === 'data_processing')!.status).toBe('revoked');
    expect(await events(id)).toBe(1);
    expect(await ds.manager.countBy(CaseHistoryEntity, { applicationId: id, action: 'revoke_consent' })).toBe(1);
  });
});
