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

  itWithDb('the seed is idempotent and holds Maria, Joel, Ramon, rule sets v1 and v2 and the seeded users', async () => {
    await seed(ds);
    await seed(ds);
    expect(await count(ds, 'users')).toBe(10);
    expect(await count(ds, 'products')).toBe(1);
    expect(await count(ds, 'ruleset_versions')).toBe(2);
    expect(await count(ds, 'applicants')).toBe(3);
    expect(await count(ds, 'override_reason_codes')).toBe(5);
    expect(await count(ds, 'tenant_settings')).toBe(1);
    // v2 carries the referral triggers and Rina's limit; v1 carries neither, so its decisions replay as before.
    const sets = (await ds.query(`SELECT version, config FROM ruleset_versions ORDER BY version`)) as { version: string; config: { referral?: unknown; authorityLimits?: Record<string, string> } }[];
    expect(sets.map((r) => r.version)).toEqual(['v1', 'v2']);
    expect(sets[0].config.referral).toBeUndefined();
    expect(sets[1].config.authorityLimits).toEqual({ [SEED_IDS.rina]: '1000000.00', [SEED_IDS.carlos]: '100000.00' });
    const [maria] = await ds.query(`SELECT name, to_char(date_of_birth, 'YYYY-MM-DD') AS dob, monthly_income, employment_years FROM sim_customers WHERE id = $1`, [SEED_IDS.mariaCustomer]);
    expect(maria).toEqual({ name: MARIA.name, dob: MARIA.dateOfBirth, monthly_income: MARIA.monthlyIncome, employment_years: MARIA.employmentYears });
    const roles = (await ds.query(`SELECT username, role FROM users ORDER BY username`)) as { username: string; role: string }[];
    expect(roles).toEqual([
      { username: 'carlos', role: 'approver' },
      { username: 'celia', role: 'credit_risk_manager' },
      { username: 'demo', role: 'demo_operator' },
      { username: 'diane', role: 'compliance' },
      { username: 'ella', role: 'loan_ops_supervisor' },
      { username: 'jun', role: 'collections' },
      { username: 'leo', role: 'tenant_admin' },
      { username: 'marco', role: 'loan_ops' },
      { username: 'paolo', role: 'loan_officer' },
      { username: 'rina', role: 'approver' },
    ]);
  });

  itWithDb('AC-S9A-12 AC-S9A-09 v2 is the one Published rule set, the database refuses a second, a version that left Draft cannot change or go, and the change log is append-only', async () => {
    const rows = (await ds.query(`SELECT version, status FROM ruleset_versions ORDER BY version`)) as { version: string; status: string }[];
    expect(rows).toEqual([{ version: 'v1', status: 'archived' }, { version: 'v2', status: 'published' }]);
    // Two Published versions may not take effect together, and a Published version needs a date (AC-S9A-22, 23).
    await expect(
      ds.query(`INSERT INTO ruleset_versions (tenant_id, product_id, version, config, status, effective_from) VALUES ($1,$2,'v9','{}','published',(SELECT effective_from FROM ruleset_versions WHERE id = $3))`, [TENANT_ID, SEED_IDS.product, SEED_IDS.ruleSetV2]),
    ).rejects.toMatchObject({ code: '23505' });
    await expect(
      ds.query(`INSERT INTO ruleset_versions (tenant_id, product_id, version, config, status) VALUES ($1,$2,'v9','{}','published')`, [TENANT_ID, SEED_IDS.product]),
    ).rejects.toMatchObject({ code: '23514' });
    await ds.query(`INSERT INTO ruleset_versions (tenant_id, product_id, version, config, status, effective_from) VALUES ($1,$2,'v9','{}','published', now() + interval '1 day')`, [TENANT_ID, SEED_IDS.product]);
    await expect(ds.query(`UPDATE ruleset_versions SET effective_from = now() + interval '2 day' WHERE version = 'v9'`)).rejects.toThrow(/effective date/);
    await expect(ds.query(`UPDATE ruleset_versions SET config = '{}' WHERE id = $1`, [SEED_IDS.ruleSetV1])).rejects.toThrow(/append-only/);
    await expect(ds.query(`DELETE FROM ruleset_versions WHERE id = $1`, [SEED_IDS.ruleSetV1])).rejects.toThrow(/append-only/);
    await ds.query(`UPDATE ruleset_versions SET status = 'archived' WHERE id = $1`, [SEED_IDS.ruleSetV1]); // a status change is allowed
    await ds.query(`INSERT INTO ruleset_change_log (tenant_id, ruleset_version_id, action, actor_id) VALUES ($1,$2,'draft',$3)`, [TENANT_ID, SEED_IDS.ruleSetV2, SEED_IDS.celia]);
    await expect(ds.query(`UPDATE ruleset_change_log SET note = 'x'`)).rejects.toThrow(/append-only/);
    await expect(ds.query(`DELETE FROM ruleset_change_log`)).rejects.toThrow(/append-only/);
    await resetAndSeed(ds);
  });

  itWithDb('AC-S8A-20 the seed holds the configuration v1, Jun and four simulated delinquent loans, one per bucket, and links none to an application', async () => {
    await seed(ds);
    await seed(ds);
    expect(await count(ds, 'collections_config')).toBe(1);
    const loans = (await ds.query(`SELECT account_number, borrower_name, days_past_due FROM sim_delinquent_loans ORDER BY days_past_due`)) as { account_number: string; borrower_name: string; days_past_due: number }[];
    expect(loans.map((l) => [l.borrower_name, l.days_past_due])).toEqual([['Gabriel Cruz', 12], ['Teresa Villanueva', 34], ['Lorna Dizon', 75], ['Benedict Ocampo', 120]]);
    expect(await count(ds, 'collection_cases')).toBe(0);
    expect(await count(ds, 'users')).toBe(10);
    expect(((await ds.query(`SELECT 1 FROM users WHERE username = 'jun' AND role = 'collections'`)) as unknown[]).length).toBe(1);
    // None of them is a booked loan: no account, schedule or disbursement carries their account numbers.
    const linked = await ds.query(
      `SELECT 1 FROM sim_delinquent_loans d
       WHERE EXISTS (SELECT 1 FROM sim_loan_accounts a WHERE a.account_number = d.account_number)
          OR EXISTS (SELECT 1 FROM sim_disbursements s WHERE s.account_number = d.account_number)
          OR EXISTS (SELECT 1 FROM sim_schedule_rows r JOIN sim_loan_accounts a ON a.id = r.account_id WHERE a.account_number = d.account_number)`,
    );
    expect(linked).toHaveLength(0);
  });

  itWithDb('AC-S8B-14 AC-S8B-19 a missed installment mark is append-only, one per installment, and the seed marks none and opens no booked case', async () => {
    await seed(ds);
    expect(await count(ds, 'sim_missed_installments')).toBe(0);
    expect(((await ds.query(`SELECT 1 FROM collection_cases WHERE application_id IS NOT NULL`)) as unknown[]).length).toBe(0);
    await ds.query(`INSERT INTO sim_missed_installments (account_number, installment, due_date, amount) VALUES ('SIM-X', 1, '2026-11-01', '100.00')`);
    await expect(ds.query(`INSERT INTO sim_missed_installments (account_number, installment, due_date, amount) VALUES ('SIM-X', 1, '2026-11-02', '100.00')`)).rejects.toMatchObject({ code: '23505' });
    await expect(ds.query(`UPDATE sim_missed_installments SET amount = '1.00' WHERE account_number = 'SIM-X'`)).rejects.toThrow(/append-only/);
    await expect(ds.query(`DELETE FROM sim_missed_installments WHERE account_number = 'SIM-X'`)).rejects.toThrow(/append-only/);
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

  itWithDb('a recommendation and an approval are append-only, one per application, and reference the decision record', async () => {
    const id = await createApplicationInStatus(ds, { status: 'Approved' });
    const [rec] = await ds.query(`SELECT id, decision_record_id FROM recommendations WHERE application_id = $1`, [id]);
    const [dec] = await ds.query(`SELECT id FROM decision_records WHERE application_id = $1`, [id]);
    expect(rec.decision_record_id).toBe(dec.id);
    await expect(ds.query(`UPDATE recommendations SET rationale = 'tampered' WHERE id = $1`, [rec.id])).rejects.toThrow(/append-only/);
    await expect(ds.query(`DELETE FROM approvals WHERE application_id = $1`, [id])).rejects.toThrow(/append-only/);
    await expect(
      ds.query(`INSERT INTO recommendations (tenant_id, application_id, decision_record_id, decision, amount, tenor_months, reason_code, rationale, author_id) VALUES ('bank-1', $1, $2, 'counter_offer', '1.00', 6, 'OV_OTHER', 'second row', $3)`, [id, dec.id, SEED_IDS.paolo]),
    ).rejects.toMatchObject({ code: '23505' });
  });

  itWithDb('a counter-offer recommendation needs its terms, and the offer terms sit beside the request', async () => {
    const id = await createApplicationInStatus(ds, { status: 'Referred' });
    const [dec] = await ds.query(`SELECT id FROM decision_records WHERE application_id = $1`, [id]);
    await expect(
      ds.query(`INSERT INTO recommendations (tenant_id, application_id, decision_record_id, decision, reason_code, rationale, author_id) VALUES ('bank-1', $1, $2, 'counter_offer', 'OV_OTHER', 'no terms given', $3)`, [id, dec.id, SEED_IDS.paolo]),
    ).rejects.toMatchObject({ code: '23514' });
    const approved = await createApplicationInStatus(ds, { status: 'Approved', amount: '200000.00', tenorMonths: 36 });
    const [row] = await ds.query(`SELECT amount, tenor_months, offered_amount, offered_tenor_months FROM applications WHERE id = $1`, [approved]);
    expect(row).toEqual({ amount: '200000.00', tenor_months: 36, offered_amount: '120000.00', offered_tenor_months: 36 });
  });

  itWithDb('a Compliance escalation is append-only and one per application; a booking request keeps its attempt counters', async () => {
    const id = await createApplicationInStatus(ds, { status: 'Declined' });
    const [dec] = await ds.query(`SELECT id FROM decision_records WHERE application_id = $1`, [id]);
    const insert = () =>
      ds.query(`INSERT INTO compliance_escalations (tenant_id, application_id, decision_record_id, reason_code, detail) VALUES ('bank-1', $1, $2, 'KO_SANCTIONS', '{}')`, [id, dec.id]);
    await insert();
    await expect(insert()).rejects.toMatchObject({ code: '23505' });
    await expect(ds.query(`UPDATE compliance_escalations SET reason_code = 'x' WHERE application_id = $1`, [id])).rejects.toThrow(/append-only/);
    await expect(ds.query(`DELETE FROM compliance_escalations WHERE application_id = $1`, [id])).rejects.toThrow(/append-only/);
    const cols = (await ds.query(`SELECT column_name FROM information_schema.columns WHERE table_name = 'booking_requests' AND column_name IN ('attempts','last_failure_reason','last_attempt_at')`)) as unknown[];
    expect(cols).toHaveLength(3);
  });

  const shape = async (): Promise<unknown> => ({
    columns: await ds.query(`SELECT table_name, column_name, data_type, is_nullable, column_default FROM information_schema.columns WHERE table_schema = 'public' AND table_name <> 'migrations' ORDER BY 1, 2`),
    constraints: await ds.query(`SELECT conrelid::regclass::text AS t, conname, contype FROM pg_constraint WHERE connamespace = 'public'::regnamespace AND conrelid::regclass::text <> 'migrations' ORDER BY 1, 2`),
  });

  itWithDb('Newest migration applied over existing data keeps every row and gives the same schema as a fresh database', async () => {
    for (const _ of ds.migrations) await ds.undoLastMigration();
    await ds.runMigrations();
    const fresh = await shape();
    await resetAndSeed(ds);
    for (const status of ['Auto-approved', 'Referred', 'Declined', 'Approved'] as const) await createApplicationInStatus(ds, { status });
    const apps = (): Promise<unknown[]> => ds.query(`SELECT * FROM applications ORDER BY id`);
    const before = { apps: await apps(), users: await count(ds, 'users'), history: await count(ds, 'case_history') };
    expect(before.apps).toHaveLength(4);
    await ds.undoLastMigration();
    await ds.runMigrations();
    expect(await apps()).toEqual(before.apps);
    expect(await count(ds, 'users')).toBe(before.users);
    expect(await count(ds, 'case_history')).toBe(before.history);
    expect(await shape()).toEqual(fresh);
  });

  itWithDb('Seed on a populated database inserts only what is missing and changes no existing row', async () => {
    const id = await createApplicationInStatus(ds, { status: 'Auto-approved' });
    await ds.query(`UPDATE users SET full_name = 'Paolo Edited' WHERE id = $1`, [SEED_IDS.paolo]);
    await ds.query(`DELETE FROM seeders`);
    const app = await ds.query(`SELECT * FROM applications WHERE id = $1`, [id]);
    const users = await count(ds, 'users');
    await seed(ds);
    expect(await ds.query(`SELECT * FROM applications WHERE id = $1`, [id])).toEqual(app);
    expect(await count(ds, 'users')).toBe(users);
    expect((await ds.query(`SELECT full_name FROM users WHERE id = $1`, [SEED_IDS.paolo]))[0].full_name).toBe('Paolo Edited');
    await resetAndSeed(ds);
  });

  itWithDb('revert drops the schema and the migration applies again', async () => {
    // Every migration is undone, newest first.
    for (const _ of ds.migrations) await ds.undoLastMigration();
    const gone = await ds.query(`SELECT to_regclass('public.case_history') AS t`);
    expect(gone[0].t).toBeNull();
    await ds.runMigrations();
    const back = await ds.query(`SELECT to_regclass('public.case_history') AS t`);
    expect(back[0].t).toBe('case_history');
    await resetAndSeed(ds);
  });
});
