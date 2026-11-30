import { randomUUID } from 'node:crypto';
import { DataSource } from 'typeorm';
import { createDataSource } from '../data-source';
import { SEED_IDS } from '../seed-data';
import { itWithDb, resetAndSeed } from '../test-support';
import { SimulatedBureau, SimulatedCore, SimulatedDisbursement, SimulatedKycAml } from './adapters';
import { SimulatorSwitches } from './switches';
import { ALL_PERSONAS, TEST_PERSONAS, insertTestPersonas } from './personas';
import { decide } from '../decisioning/rules';
import { RULESET_V1 } from '../seed-data';

const switches = new SimulatorSwitches();
const bureau = new SimulatedBureau(switches);
const kyc = new SimulatedKycAml(switches);

describe('simulated bureau and KYC/AML (no database)', () => {
  it('AC-F1-12 Maria bureau result carries the decision inputs and the raw response', async () => {
    const r = await bureau.pull(SEED_IDS.mariaCustomer);
    expect(r).toMatchObject({
      file: 'full',
      monthlyObligations: '16200.00',
      existingDefault: false,
      delinquencies12m: 0,
      creditHistoryYears: 6,
      simulated: true,
    });
    expect(r.raw).toBeDefined();
  });

  it('AC-F1-12 Maria KYC/AML result carries the decision inputs and the raw response', async () => {
    const r = await kyc.screen(SEED_IDS.mariaCustomer);
    expect(r).toMatchObject({ kyc: 'pass', sanctionsHit: false, fraud: 'low', simulated: true });
    expect(r.raw).toBeDefined();
  });

  it('AC-F1-12 same input gives the same output on every call', async () => {
    for (const p of ALL_PERSONAS) {
      expect(await bureau.pull(p.customerId)).toEqual(await bureau.pull(p.customerId));
      expect(await kyc.screen(p.customerId)).toEqual(await kyc.screen(p.customerId));
    }
  });

  it('AC-F1-15 every bureau and KYC result is labelled simulated, including unknown ids', async () => {
    for (const id of [...ALL_PERSONAS.map((p) => p.customerId), randomUUID()]) {
      expect((await bureau.pull(id)).simulated).toBe(true);
      expect((await kyc.screen(id)).simulated).toBe(true);
    }
  });

  it('AC-F1-12 an unknown customer id gets a none bureau file', async () => {
    expect(await bureau.pull(randomUUID())).toMatchObject({ file: 'none', existingDefault: false, delinquencies12m: 0 });
  });
});

describe('simulated core and disbursement', () => {
  let ds: DataSource;
  let core: SimulatedCore;
  let disb: SimulatedDisbursement;

  beforeAll(async () => {
    if (!process.env.DATABASE_URL) return;
    ds = createDataSource(process.env.DATABASE_URL);
    await ds.initialize();
    await resetAndSeed(ds);
    await insertTestPersonas(ds);
    core = new SimulatedCore(ds, switches);
    disb = new SimulatedDisbursement(ds);
  });
  afterAll(async () => {
    if (ds?.isInitialized) await ds.destroy();
  });

  const count = async (table: string): Promise<number> => Number((await ds.query(`SELECT count(*) AS n FROM ${table}`))[0].n);
  const request = (key = randomUUID()) => ({ idempotencyKey: key, applicationId: randomUUID(), principal: '150000.00', tenorMonths: 24, annualRate: '0.1200' });

  itWithDb('AC-F1-12 Maria core record is stable: age 36 date of birth, income 90000.00', async () => {
    const a = await core.getCustomer(SEED_IDS.mariaCustomer);
    expect(a).toEqual(await core.getCustomer(SEED_IDS.mariaCustomer));
    expect(a).toMatchObject({ name: 'Maria Santos', dateOfBirth: '1990-03-14', monthlyIncome: '90000.00', employmentYears: 5, simulated: true });
    expect(await core.getCustomer(randomUUID())).toBeNull();
    expect(await core.getCustomer('not-a-uuid')).toBeNull();
  });

  itWithDb('AC-F1-11 each persona hits only its own knockout, end to end through the ports', async () => {
    const expected: Record<string, string[]> = {
      age19: ['age'],
      age66: ['age'],
      existingDefault: ['existing_default'],
      dti50: ['debt_to_income'],
      sanctionsHit: ['sanctions'],
      referBand: [],
      score700: [],
      joel: [],
      ramon: ['sanctions'],
      relatedParty: [],
    };
    for (const [name, p] of Object.entries(TEST_PERSONAS)) {
      const c = (await core.getCustomer(p.customerId))!;
      const b = await bureau.pull(p.customerId);
      const k = await kyc.screen(p.customerId);
      const r = decide(
        { application: { amount: '100000.00', tenorMonths: 24 }, customer: c, bureau: b, kyc: k, asOf: '2026-11-28' },
        RULESET_V1,
      );
      expect(r.ruleResults.filter((x) => !x.passed).map((x) => x.rule)).toEqual(expected[name]);
      // AC-S3-16: Ramon is declined by the sanctions knockout before any score.
      if (name === 'ramon') expect(r).toMatchObject({ outcome: 'decline', score: null, reasonCodes: [{ code: 'KO_SANCTIONS' }] });
    }
  });

  itWithDb('AC-F1-23 the created account carries the worked-example schedule and is labelled simulated', async () => {
    const a = await core.createLoanAccount(request());
    expect(a).toMatchObject({ simulated: true, created: true, totalInterest: '19464.49', totalPaid: '169464.49', annualRate: '0.1200', principal: '150000.00' });
    expect(a.accountNumber).toMatch(/^SIM-\d{10}$/);
    expect(a.schedule).toHaveLength(24);
    expect(a.schedule[0].instalment).toBe('7061.02');
    expect(a.schedule[23]).toMatchObject({ instalment: '7061.03', balance: '0.00' });
  });

  itWithDb('AC-F1-26 repeated account creation returns the original and creates no duplicate rows', async () => {
    const req = request();
    const first = await core.createLoanAccount(req);
    const accounts = await count('sim_loan_accounts');
    const rows = await count('sim_schedule_rows');
    const again = await core.createLoanAccount(req);
    expect(again).toEqual({ ...first, created: false });
    expect(await count('sim_loan_accounts')).toBe(accounts);
    expect(await count('sim_schedule_rows')).toBe(rows);
  });

  itWithDb('AC-F1-26 concurrent account creation with one key yields one account', async () => {
    const req = request();
    const before = await count('sim_loan_accounts');
    const results = await Promise.all([core.createLoanAccount(req), core.createLoanAccount(req), core.createLoanAccount(req)]);
    expect(new Set(results.map((r) => r.accountNumber)).size).toBe(1);
    expect(results.filter((r) => r.created)).toHaveLength(1);
    expect(await count('sim_loan_accounts')).toBe(before + 1);
  });

  itWithDb('AC-F1-26 account creation inside a caller transaction rolls back with it', async () => {
    const req = request();
    const before = await count('sim_loan_accounts');
    await expect(
      ds.transaction(async (m) => {
        await core.createLoanAccount(req, m);
        throw new Error('abort');
      }),
    ).rejects.toThrow('abort');
    expect(await count('sim_loan_accounts')).toBe(before);
  });

  itWithDb('AC-F1-26 repeated disbursement returns the same id and status and no second row', async () => {
    const req = { idempotencyKey: randomUUID(), applicationId: randomUUID(), accountNumber: 'SIM-1', amount: '150000.00' };
    const first = await disb.disburse(req);
    expect(first).toMatchObject({ simulated: true, status: 'released', created: true, amount: '150000.00' });
    const before = await count('sim_disbursements');
    const again = await disb.disburse(req);
    expect(again).toEqual({ ...first, created: false });
    expect(await count('sim_disbursements')).toBe(before);
  });
});
