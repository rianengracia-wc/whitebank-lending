import { randomUUID } from 'node:crypto';
import { parseLoanAccountResult } from '@whitebank/contracts';
import type { CorePort, CreateLoanAccountRequest } from '@whitebank/contracts';
import { Check, ConformanceFactory, ConformanceHarness, failureOf, quick, register } from './harness';

const newRequest = (): CreateLoanAccountRequest => ({
  idempotencyKey: randomUUID(),
  applicationId: randomUUID(),
  principal: '150000.00',
  tenorMonths: 24,
  annualRate: '0.1200',
});

/** Written against the port contract and its validator only, so a real core adapter can run it too (LND-IH-009). */
export const coreChecks = (h: ConformanceHarness<CorePort>): Check[] => {
  const create = (r: CreateLoanAccountRequest) => quick.call('core', () => h.port.createLoanAccount(r), parseLoanAccountResult);
  return [
    ['AC-S3-30 a known customer is found, labelled simulated, and an unknown one is null', async () => {
      const c = await h.port.getCustomer(h.customerId);
      expect(c).toMatchObject({ customerId: h.customerId, simulated: true });
      expect(await h.port.getCustomer(randomUUID())).toBeNull();
    }],
    ['AC-S3-30 an account is created with a schedule that matches the contract', async () => {
      const r = newRequest();
      const a = parseLoanAccountResult(await h.port.createLoanAccount(r));
      expect(a).toMatchObject({ simulated: true, created: true, principal: r.principal, tenorMonths: r.tenorMonths });
      expect(a.schedule).toHaveLength(r.tenorMonths);
      expect(a.schedule[a.schedule.length - 1].balance).toBe('0.00');
    }],
    ['AC-S3-30 a repeat with the same key returns the same account with created false', async () => {
      const r = newRequest();
      const first = await h.port.createLoanAccount(r);
      expect(await h.port.createLoanAccount(r)).toEqual({ ...first, created: false });
    }],
    ['AC-S3-30 an outage is reported as unavailable after 3 attempts', async () => {
      if (!h.setMode) return;
      h.setMode('outage');
      expect(await failureOf('core', create(newRequest()))).toMatchObject({ cause: 'outage', attempts: 3 });
    }],
    ['AC-S3-30 a timeout is reported as unavailable after 3 attempts', async () => {
      if (!h.setMode) return;
      h.setMode('timeout');
      expect(await failureOf('core', create(newRequest()))).toMatchObject({ cause: 'timeout', attempts: 3 });
    }],
    ['AC-S3-30 a malformed reply is reported as unavailable after 1 attempt with the raw reply', async () => {
      if (!h.setMode) return;
      h.setMode('malformed');
      const e = await failureOf('core', create(newRequest()));
      expect(e).toMatchObject({ cause: 'malformed', attempts: 1 });
      expect(e.raw).toBeDefined();
    }],
    ['AC-S3-30 after a failure after commit a repeat with the same key returns the existing account', async () => {
      if (!h.setMode) return;
      const r = newRequest();
      h.setMode('failure_after_commit');
      await failureOf('core', create(r));
      h.setMode('off');
      expect(await h.port.createLoanAccount(r)).toMatchObject({ created: false, principal: r.principal });
    }],
  ];
};

export const runCoreConformance = (factory: ConformanceFactory<CorePort>): void => register('core conformance', factory, coreChecks);
