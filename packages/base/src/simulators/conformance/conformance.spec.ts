import { randomUUID } from 'node:crypto';
import type { BureauPort, CorePort, KycAmlPort } from '@whitebank/contracts';
import { createDataSource } from '../../data-source';
import { SEED_IDS } from '../../seed-data';
import { resetAndSeed } from '../../test-support';
import { SimulatedBureau, SimulatedCore, SimulatedKycAml } from '../adapters';
import { TEST_PERSONAS } from '../personas';
import { SimulatorSwitches } from '../switches';
import { bureauChecks, runBureauConformance } from './bureau.conformance';
import { coreChecks, runCoreConformance } from './core.conformance';
import type { ConformanceHarness } from './harness';
import { kycAmlChecks, runKycAmlConformance } from './kyc-aml.conformance';
import { runOcrConformance } from './ocr.conformance';
import { runVirusScanConformance } from './virus-scan.conformance';
import { SimulatedOcr } from '../ocr.adapter';
import { SimulatedVirusScan } from '../virus-scan.adapter';

runBureauConformance(() => {
  const switches = new SimulatorSwitches();
  return { port: new SimulatedBureau(switches), customerId: SEED_IDS.mariaCustomer, setMode: (m, t) => void switches.set('bureau', m, t) };
});

runKycAmlConformance(() => {
  const switches = new SimulatorSwitches();
  return {
    port: new SimulatedKycAml(switches),
    customerId: SEED_IDS.mariaCustomer,
    sanctionedCustomerId: TEST_PERSONAS.sanctionsHit.customerId,
    relatedPartyCustomerId: TEST_PERSONAS.relatedParty.customerId,
    otherCustomerIds: [TEST_PERSONAS.joel.customerId, TEST_PERSONAS.ramon.customerId],
    setMode: (m, t) => void switches.set('kyc_aml', m, t),
  };
});

runVirusScanConformance(() => {
  const switches = new SimulatorSwitches();
  return { port: new SimulatedVirusScan(switches), customerId: '', setMode: (m, t) => void switches.set('virus_scan', m, t) };
});

runOcrConformance(() => {
  const switches = new SimulatorSwitches();
  return { port: new SimulatedOcr(switches), customerId: '', setMode: (m, t) => void switches.set('ocr', m, t) };
});

if (process.env.DATABASE_URL) {
  runCoreConformance(async () => {
    const ds = createDataSource(process.env.DATABASE_URL!);
    await ds.initialize();
    await resetAndSeed(ds);
    const switches = new SimulatorSwitches();
    return {
      port: new SimulatedCore(ds, switches),
      customerId: SEED_IDS.mariaCustomer,
      setMode: (m, t) => void switches.set('core', m, t),
      teardown: () => ds.destroy(),
    };
  });
} else if (process.env.CI === 'true') {
  it('AC-S3-30 the core conformance suite needs DATABASE_URL', () => {
    throw new Error('DATABASE_URL is required when CI is true');
  });
} else {
  console.warn('WARNING: DATABASE_URL not set, SKIPPING the core conformance suite');
}

/** Runs every check of a suite directly and returns the names of the ones that failed. */
async function failedChecks<P>(checks: (h: ConformanceHarness<P>) => readonly (readonly [string, () => Promise<void>])[], h: ConformanceHarness<P>) {
  const failed: string[] = [];
  for (const [name, run] of checks(h)) {
    try {
      await run();
    } catch {
      failed.push(name);
    }
  }
  return failed;
}

describe('a deliberately broken adapter fails the suites (AC-S3-30)', () => {
  const bad = { file: 'banana', simulated: false };
  const noop = () => undefined;

  it('AC-S3-30 a bureau that returns a bad file and never labels simulated fails the shape check', async () => {
    const port = { pull: async () => bad } as unknown as BureauPort;
    const failed = await failedChecks(bureauChecks, { port, customerId: SEED_IDS.mariaCustomer, setMode: noop });
    expect(failed).toContain('AC-S3-30 the result matches the contract and is labelled simulated');
  });

  it('AC-S3-30 a bureau that ignores outage mode fails the outage check', async () => {
    const good = new SimulatedBureau(new SimulatorSwitches());
    const failed = await failedChecks(bureauChecks, { port: good, customerId: SEED_IDS.mariaCustomer, setMode: noop });
    expect(failed).toContain('AC-S3-30 an outage is reported as unavailable after 3 attempts');
  });

  it('AC-S3-30 a KYC that never reports a sanction fails the sanctions check', async () => {
    const port = { screen: async () => ({ kyc: 'pass', sanctionsHit: false, fraud: 'low', simulated: true }) } as unknown as KycAmlPort;
    const failed = await failedChecks(kycAmlChecks, { port, customerId: randomUUID(), sanctionedCustomerId: randomUUID() });
    expect(failed).toEqual(['AC-S3-30 the sanctions persona has a sanctions hit and a normal customer has none']);
  });

  it('AC-S3-30 a core that creates a new account on every call fails the idempotency check', async () => {
    const port = {
      getCustomer: async (id: string) => ({ customerId: id, simulated: true }),
      createLoanAccount: async (r: { principal: string; tenorMonths: number }) => ({
        simulated: true,
        created: true,
        accountNumber: randomUUID(),
        principal: r.principal,
        tenorMonths: r.tenorMonths,
        annualRate: '0.1200',
        totalInterest: '1.00',
        totalPaid: '2.00',
        schedule: Array.from({ length: r.tenorMonths }, () => ({ number: 1, instalment: '1.00', interest: '0.00', principal: '1.00', balance: '0.00' })),
      }),
    } as unknown as CorePort;
    const failed = await failedChecks(coreChecks, { port, customerId: randomUUID() });
    expect(failed).toContain('AC-S3-30 a repeat with the same key returns the same account with created false');
  });
});
