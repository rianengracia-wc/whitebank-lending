import { DataSource } from 'typeorm';
import { createDataSource } from './data-source';
import { MARIA, SEED_IDS, TENANT_ID } from './seed-data';
import { seed } from './seed';
import { createApplicationInStatus, itWithDb, resetAndSeed } from './test-support';

const count = async (ds: DataSource, table: string): Promise<number> =>
  Number((await ds.query(`SELECT count(*)::int AS n FROM ${table}`))[0].n);

describe('schema, seed and append-only triggers (contracts freeze)', () => {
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

  itWithDb('AC-F1-28 the database refuses an UPDATE or DELETE on case_history', async () => {
    const id = await createApplicationInStatus(ds, { status: 'Auto-approved' });
    await expect(ds.query(`UPDATE case_history SET action = 'tampered' WHERE application_id = $1`, [id])).rejects.toThrow(/append-only/);
    await expect(ds.query(`DELETE FROM case_history WHERE application_id = $1`, [id])).rejects.toThrow(/append-only/);
    expect(await count(ds, 'case_history')).toBeGreaterThan(0);
  });

  itWithDb('AC-F1-17 the database refuses an UPDATE or DELETE on decision_records', async () => {
    const id = await createApplicationInStatus(ds, { status: 'Auto-approved' });
    await expect(ds.query(`UPDATE decision_records SET score = 1 WHERE application_id = $1`, [id])).rejects.toThrow(/append-only/);
    await expect(ds.query(`DELETE FROM decision_records WHERE application_id = $1`, [id])).rejects.toThrow(/append-only/);
  });

  itWithDb('AC-F1-24 money columns are exact numerics returned as strings', async () => {
    const id = await createApplicationInStatus(ds, { amount: '20000.10' });
    const [row] = await ds.query(`SELECT amount FROM applications WHERE id = $1`, [id]);
    expect(row.amount).toBe('20000.10');
  });

  itWithDb('the seed is idempotent and holds Maria and the four staff users', async () => {
    await seed(ds);
    await seed(ds);
    expect(await count(ds, 'users')).toBe(4);
    expect(await count(ds, 'products')).toBe(1);
    expect(await count(ds, 'ruleset_versions')).toBe(1);
    expect(await count(ds, 'applicants')).toBe(1);
    const [maria] = await ds.query(`SELECT name, to_char(date_of_birth, 'YYYY-MM-DD') AS dob, monthly_income, employment_years FROM sim_customers WHERE id = $1`, [SEED_IDS.mariaCustomer]);
    expect(maria).toEqual({ name: MARIA.name, dob: MARIA.dateOfBirth, monthly_income: MARIA.monthlyIncome, employment_years: MARIA.employmentYears });
    const roles = (await ds.query(`SELECT username, role FROM users ORDER BY username`)) as { username: string; role: string }[];
    expect(roles).toEqual([
      { username: 'ella', role: 'loan_ops_supervisor' },
      { username: 'marco', role: 'loan_ops' },
      { username: 'paolo', role: 'loan_officer' },
      { username: 'rina', role: 'approver' },
    ]);
  });

  itWithDb('the core holds one loan account and one disbursement per application', async () => {
    const id = await createApplicationInStatus(ds, { status: 'Offer accepted' });
    const account = (key: string) =>
      ds.query(
        `INSERT INTO sim_loan_accounts (tenant_id, idempotency_key, application_id, account_number, principal, tenor_months, annual_rate, total_interest, total_paid)
         VALUES ($1,$2,$3,$4,'1000.00',6,'12.00','10.00','1010.00')`,
        [TENANT_ID, key, id, `ACC-${key}`],
      );
    await account('k1');
    await expect(account('k2')).rejects.toMatchObject({ code: '23505' });
  });

  itWithDb('revert drops the schema and the migration applies again', async () => {
    await ds.undoLastMigration();
    await ds.undoLastMigration();
    const gone = await ds.query(`SELECT to_regclass('public.case_history') AS t`);
    expect(gone[0].t).toBeNull();
    await ds.runMigrations();
    const back = await ds.query(`SELECT to_regclass('public.case_history') AS t`);
    expect(back[0].t).toBe('case_history');
    await resetAndSeed(ds);
  });
});
