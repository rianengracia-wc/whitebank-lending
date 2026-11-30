import { DataSource } from 'typeorm';
import { createDataSource } from '../../data-source';
import { createTenantSettings, itWithDb, resetAndSeed } from '../../test-support';
import { manilaDate, tenantToday } from './dates';

describe('manilaDate', () => {
  it('is already the next day in Manila at 20:00 UTC (04:00 local)', () => {
    expect(manilaDate(new Date('2026-11-27T20:00:00Z'))).toBe('2026-11-28');
  });

  it('is still the same day at 15:59 UTC (23:59 local)', () => {
    expect(manilaDate(new Date('2026-11-27T15:59:00Z'))).toBe('2026-11-27');
  });
});

describe('tenantToday', () => {
  let ds: DataSource;
  beforeAll(async () => {
    if (!process.env.DATABASE_URL) return;
    ds = createDataSource(process.env.DATABASE_URL);
    await ds.initialize();
    await resetAndSeed(ds);
  });
  afterAll(async () => {
    if (ds?.isInitialized) await ds.destroy();
  });

  itWithDb('AC-PLT-08 uses the tenant time zone for the business date and Asia/Manila by default', async () => {
    const at = new Date('2026-11-27T20:00:00Z'); // 04:00 on 28 Nov in Manila, 10:00 on 27 Nov in Honolulu
    expect(await tenantToday(ds.manager, at)).toBe('2026-11-28');
    await createTenantSettings(ds, 2, { timeZone: 'Pacific/Honolulu' });
    expect(await tenantToday(ds.manager, at)).toBe('2026-11-27');
  });

  itWithDb('AC-PLT-08 an unreadable stored zone falls back to the default instead of failing', async () => {
    await createTenantSettings(ds, 3, { timeZone: 'Not/AZone' });
    expect(await tenantToday(ds.manager, new Date('2026-11-27T20:00:00Z'))).toBe('2026-11-28');
  });
});