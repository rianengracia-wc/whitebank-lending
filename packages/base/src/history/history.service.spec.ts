import { DataSource } from 'typeorm';
import { CaseHistoryEntity } from '../entities';
import { SEED_IDS, TENANT_ID } from '../seed-data';
import { createDataSource } from '../data-source';
import * as testing from '../test-support';
import { HistoryService } from './history.service';

describe('HistoryService', () => {
  let ds: DataSource;
  let service: HistoryService;
  let appId: string;

  const entry = (action: string, from: 'Submitted' | null, to: 'Auto-approved' | 'Submitted' | null) => ({
    tenantId: TENANT_ID,
    applicationId: appId,
    actor: { type: 'user' as const, id: SEED_IDS.paolo, name: 'Paolo Tan' },
    action,
    fromStatus: from,
    toStatus: to,
  });

  beforeAll(async () => {
    if (!process.env.DATABASE_URL) return;
    ds = createDataSource(process.env.DATABASE_URL);
    await ds.initialize();
    await testing.resetAndSeed(ds);
    service = new HistoryService(ds.getRepository(CaseHistoryEntity));
  });
  afterAll(async () => {
    if (ds?.isInitialized) await ds.destroy();
  });
  beforeEach(async () => {
    if (ds) appId = await testing.createApplicationInStatus(ds, { status: 'Submitted' });
  });

  testing.itWithDb('AC-F1-28 append inside a transaction writes an entry with actor, action, statuses and time', async () => {
    await ds.transaction((m) =>
      service.append(m, { ...entry('decided', 'Submitted', 'Auto-approved'), actor: { type: 'system', name: 'system' }, note: { outcome: 'auto_approve' }, simulated: true }),
    );
    const list = await service.list(appId);
    const last = list[list.length - 1];
    expect(last).toMatchObject({
      actorType: 'system',
      actorName: 'system',
      action: 'decided',
      fromStatus: 'Submitted',
      toStatus: 'Auto-approved',
      note: { outcome: 'auto_approve' },
      simulated: true,
    });
    expect(Number.isNaN(Date.parse(last.createdAt))).toBe(false);
  });

  testing.itWithDb('AC-F1-28 entries come back oldest first with non-decreasing times', async () => {
    await ds.transaction(async (m) => {
      await service.append(m, entry('first', 'Submitted', 'Auto-approved'));
      await service.append(m, entry('second', null, null));
    });
    await ds.transaction((m) => service.append(m, entry('third', null, null)));
    const list = await service.list(appId);
    expect(list.map((e) => e.action)).toEqual(['fixture', 'first', 'second', 'third']);
    for (let i = 1; i < list.length; i++) expect(Date.parse(list[i].createdAt)).toBeGreaterThanOrEqual(Date.parse(list[i - 1].createdAt));
  });

  testing.itWithDb('AC-F1-28 a failed change leaves no entry and a successful one keeps its entry', async () => {
    const before = (await service.list(appId)).length;
    await expect(
      ds.transaction(async (m) => {
        await service.append(m, entry('doomed', 'Submitted', 'Auto-approved'));
        throw new Error('state change failed');
      }),
    ).rejects.toThrow('state change failed');
    expect(await service.list(appId)).toHaveLength(before);
    await ds.transaction((m) => service.append(m, entry('kept', 'Submitted', 'Auto-approved')));
    expect(await service.list(appId)).toHaveLength(before + 1);
  });

  testing.itWithDb('AC-F1-28 the service has no update or delete path and the database refuses a change', async () => {
    expect(Object.getOwnPropertyNames(HistoryService.prototype).sort()).toEqual(['append', 'constructor', 'list']);
    await expect(ds.query(`UPDATE case_history SET action = 'x' WHERE application_id = $1`, [appId])).rejects.toThrow();
    await expect(ds.query(`DELETE FROM case_history WHERE application_id = $1`, [appId])).rejects.toThrow();
    expect(await service.list(appId)).toHaveLength(1);
  });
});
