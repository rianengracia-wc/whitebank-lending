import { randomUUID } from 'node:crypto';
import { PortMalformedError, parseBureauResult, parseKycAmlResult, parseLoanAccountResult } from '@whitebank/contracts';
import { DataSource } from 'typeorm';
import { createDataSource } from '../data-source';
import { SEED_IDS } from '../seed-data';
import { itWithDb, resetAndSeed } from '../test-support';
import { SimulatedBureau, SimulatedCore, SimulatedKycAml } from './adapters';
import { SimulatorSwitches } from './switches';

const switches = new SimulatorSwitches();
const bureau = new SimulatedBureau(switches);
const kyc = new SimulatedKycAml(switches);
const pending = (p: Promise<unknown>) => Promise.race([p.then(() => 'answered'), new Promise((r) => setTimeout(() => r('pending'), 30))]);

describe('simulator switches (AC-S3-30)', () => {
  afterEach(() => switches.reset());

  for (const [name, call, valid] of [
    ['bureau', () => bureau.pull(SEED_IDS.mariaCustomer), parseBureauResult],
    ['kyc_aml', () => kyc.screen(SEED_IDS.mariaCustomer), parseKycAmlResult],
  ] as const) {
    it(`AC-S3-30 ${name}: outage throws at once`, async () => {
      switches.set(name, 'outage');
      await expect(call()).rejects.toThrow(/down/);
    });

    it(`AC-S3-30 ${name}: timeout never answers`, async () => {
      switches.set(name, 'timeout');
      expect(await pending(call())).toBe('pending');
    });

    it(`AC-S3-30 ${name}: malformed fails the contract validator`, async () => {
      switches.set(name, 'malformed');
      expect(() => valid(undefined)).toThrow(PortMalformedError);
      const reply = await call();
      expect(typeof reply).toBe('string');
      expect(() => valid(reply)).toThrow(PortMalformedError);
    });

    it(`AC-S3-30 ${name}: off restores the persona`, async () => {
      switches.set(name, 'outage');
      switches.set(name, 'off');
      expect(valid(await call())).toMatchObject({ simulated: true });
    });

    it(`AC-S3-07 ${name}: a counted mode clears itself`, async () => {
      switches.set(name, 'outage', 1);
      await expect(call()).rejects.toThrow();
      expect(valid(await call())).toBeTruthy();
      expect(switches.snapshot()[name]).toEqual({ mode: 'off', remaining: null });
    });
  }

  it('AC-S3-30 the core: getCustomer is never affected and a malformed reply fails the validator', async () => {
    const core = new SimulatedCore({ query: async () => [] } as never, switches);
    switches.set('core', 'outage');
    expect(await core.getCustomer(randomUUID())).toBeNull();
    switches.set('core', 'malformed');
    const reply = await core.createLoanAccount({} as never);
    expect(reply).not.toHaveProperty('accountNumber');
    expect(() => parseLoanAccountResult(reply)).toThrow(PortMalformedError);
  });

  describe('the core with a database', () => {
    let ds: DataSource;
    let core: SimulatedCore;
    beforeAll(async () => {
      if (!process.env.DATABASE_URL) return;
      ds = createDataSource(process.env.DATABASE_URL);
      await ds.initialize();
      await resetAndSeed(ds);
      core = new SimulatedCore(ds, switches);
    });
    afterAll(async () => {
      if (ds?.isInitialized) await ds.destroy();
    });
    const req = () => ({ idempotencyKey: randomUUID(), applicationId: randomUUID(), principal: '150000.00', tenorMonths: 24, annualRate: '0.1200' });

    itWithDb('AC-S3-30 core outage fails at once and off restores account creation', async () => {
      switches.set('core', 'outage');
      await expect(core.createLoanAccount(req())).rejects.toThrow(/down/);
      switches.set('core', 'off');
      expect((await core.createLoanAccount(req())).created).toBe(true);
    });

    itWithDb('AC-S3-30 core timeout never answers', async () => {
      switches.set('core', 'timeout');
      expect(await pending(core.createLoanAccount(req()))).toBe('pending');
    });

    itWithDb('AC-S3-30 core failure after commit: the call fails, the account exists, a repeat with the key returns it with created false', async () => {
      const r = req();
      switches.set('core', 'failure_after_commit', 1);
      await expect(core.createLoanAccount(r)).rejects.toThrow(/after it committed/);
      const again = await core.createLoanAccount(r);
      expect(again).toMatchObject({ created: false, simulated: true });
      expect(again.schedule).toHaveLength(24);
    });

    itWithDb('AC-S3-30 failure after commit survives a rollback of the caller transaction', async () => {
      const r = req();
      switches.set('core', 'failure_after_commit', 1);
      await expect(
        ds.transaction(async (m) => {
          await core.createLoanAccount(r, m).catch(() => undefined);
          throw new Error('abort');
        }),
      ).rejects.toThrow('abort');
      expect((await core.createLoanAccount(r)).created).toBe(false);
    });
  });
});
