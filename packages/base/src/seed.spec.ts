import { DataSource } from 'typeorm';
import { createDataSource } from './data-source';
import { SEED_IDS } from './seed-data';
import { SEEDERS, seed, type Seeder } from './seed';
import { itWithDb, resetAndSeed } from './test-support';

const TABLES = ['products', 'ruleset_versions', 'override_reason_codes', 'tenant_settings', 'users', 'applicants', 'sim_customers', 'consent_texts', 'holiday_calendars', 'holidays'];
const NAMES = ['reference-data', 'demo-users', 'demo-applicants', 'document-reference-data', 'consent-texts', 'collections-demo', 'holiday-calendar'];

const counts = async (ds: DataSource): Promise<Record<string, number>> => {
  const out: Record<string, number> = {};
  for (const t of TABLES) out[t] = Number((await ds.query(`SELECT count(*)::int AS n FROM ${t}`))[0].n);
  return out;
};
const recorded = async (ds: DataSource): Promise<{ name: string; ran_at: Date }[]> =>
  ds.query(`SELECT name, ran_at FROM seeders ORDER BY name`);

describe('seeders are tracked in the database like migrations (dev-deployment)', () => {
  let ds: DataSource;

  beforeAll(async () => {
    if (!process.env.DATABASE_URL) return;
    ds = createDataSource(process.env.DATABASE_URL);
    await ds.initialize();
  });
  beforeEach(async () => {
    if (ds?.isInitialized) await resetAndSeed(ds);
  });
  afterAll(async () => {
    if (ds?.isInitialized) await ds.destroy();
  });

  itWithDb('First seed: every seeder runs in order and is recorded once', async () => {
    expect((await recorded(ds)).map((r) => r.name)).toEqual([...NAMES].sort());
    expect(SEEDERS.map((s) => s.name)).toEqual(NAMES);
    expect(await counts(ds)).toEqual({ products: 1, ruleset_versions: 2, override_reason_codes: 5, tenant_settings: 1, users: 10, applicants: 3, sim_customers: 3, consent_texts: 5, holiday_calendars: 1, holidays: 36 });
    const [{ n }] = await ds.query(`SELECT count(*)::int AS n FROM users WHERE id = $1`, [SEED_IDS.paolo]);
    expect(n).toBe(1);
  });

  itWithDb('First seed carries the rows added by later slices: every seed user, and one published rule set pinned for new applications', async () => {
    const names = (await ds.query(`SELECT username FROM users ORDER BY username`)).map((r: { username: string }) => r.username);
    expect(names).toEqual(['carlos', 'celia', 'diane', 'demo', 'ella', 'jun', 'leo', 'marco', 'paolo', 'rina'].sort());
    const published = await ds.query(`SELECT version FROM ruleset_versions WHERE status = 'published'`);
    expect(published).toEqual([{ version: 'v2' }]);
  });

  itWithDb('Second seed is a no-op: nothing runs, no row changes, run times are kept', async () => {
    const before = { rows: await counts(ds), seeders: await recorded(ds) };
    expect(await seed(ds)).toEqual([]);
    expect(await counts(ds)).toEqual(before.rows);
    expect(await recorded(ds)).toEqual(before.seeders);
  });

  itWithDb('A new seeder runs once, on the first of two runs, and the earlier ones never again', async () => {
    const extra: Seeder = {
      name: 'extra-reason',
      run: async (m) => void (await m.query(`INSERT INTO override_reason_codes (code, tenant_id, label) VALUES ('OV_EXTRA', 'bank-1', 'Extra') ON CONFLICT (code) DO NOTHING`)),
    };
    expect(await seed(ds, [...SEEDERS, extra])).toEqual(['extra-reason']);
    expect(await seed(ds, [...SEEDERS, extra])).toEqual([]);
    expect((await counts(ds)).override_reason_codes).toBe(6);
  });

  itWithDb('A failing seeder leaves no record and none of its rows', async () => {
    const broken: Seeder = {
      name: 'broken',
      run: async (m) => {
        await m.query(`INSERT INTO override_reason_codes (code, tenant_id, label) VALUES ('OV_BROKEN', 'bank-1', 'Broken')`);
        throw new Error('seeder failed');
      },
    };
    await expect(seed(ds, [...SEEDERS, broken])).rejects.toThrow('seeder failed');
    expect((await recorded(ds)).map((r) => r.name)).not.toContain('broken');
    expect(await ds.query(`SELECT 1 FROM override_reason_codes WHERE code = 'OV_BROKEN'`)).toHaveLength(0);
  });

  itWithDb('Database seeded before tracking existed: no row changes and the names are recorded', async () => {
    await ds.query(`DELETE FROM seeders`);
    const before = await counts(ds);
    expect(await seed(ds)).toEqual(NAMES);
    expect(await counts(ds)).toEqual(before);
    expect((await recorded(ds)).map((r) => r.name)).toEqual([...NAMES].sort());
  });
});
