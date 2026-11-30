import { parseKycAmlResult } from '@whitebank/contracts';
import type { KycAmlPort } from '@whitebank/contracts';
import { Check, ConformanceFactory, ConformanceHarness, failureOf, quick, register } from './harness';

/** Written against the port contract and its validator only, so a real KYC/AML adapter can run it too (LND-IH-009). */
export const kycAmlChecks = (h: ConformanceHarness<KycAmlPort>): Check[] => {
  const screen = () => quick.call('kyc_aml', () => h.port.screen(h.customerId), parseKycAmlResult);
  return [
    ['AC-S3-30 the result matches the contract and is labelled simulated', async () => {
      const r = await h.port.screen(h.customerId);
      expect(parseKycAmlResult(r)).toBe(r);
      expect(r.simulated).toBe(true);
    }],
    ['AC-S3-30 the same customer gives the same result every time', async () => {
      expect(await h.port.screen(h.customerId)).toEqual(await h.port.screen(h.customerId));
    }],
    ['AC-S3-30 the sanctions persona has a sanctions hit and a normal customer has none', async () => {
      expect((await h.port.screen(h.customerId)).sanctionsHit).toBe(false);
      if (h.sanctionedCustomerId) expect((await h.port.screen(h.sanctionedCustomerId)).sanctionsHit).toBe(true);
    }],
    ['AC-CMP-01 the related-party persona is flagged, repeatably and labelled simulated; the others are not (AC-CMP-06)', async () => {
      if (!h.relatedPartyCustomerId) return;
      const r = await h.port.screen(h.relatedPartyCustomerId);
      expect(r).toMatchObject({ relatedParty: true, sanctionsHit: false, simulated: true });
      expect(await h.port.screen(h.relatedPartyCustomerId)).toEqual(r);
      expect(r.raw).toMatchObject({ relatedParty: true });
      expect((await h.port.screen(h.customerId)).relatedParty).toBeFalsy();
      for (const id of h.otherCustomerIds ?? []) expect((await h.port.screen(id)).relatedParty).toBeFalsy();
    }],
    ['AC-S3-30 an outage is reported as unavailable after 3 attempts', async () => {
      if (!h.setMode) return;
      h.setMode('outage');
      expect(await failureOf('kyc_aml', screen())).toMatchObject({ cause: 'outage', attempts: 3 });
    }],
    ['AC-S3-30 a timeout is reported as unavailable after 3 attempts', async () => {
      if (!h.setMode) return;
      h.setMode('timeout');
      expect(await failureOf('kyc_aml', screen())).toMatchObject({ cause: 'timeout', attempts: 3 });
    }],
    ['AC-S3-30 a malformed reply is reported as unavailable after 1 attempt with the raw reply', async () => {
      if (!h.setMode) return;
      h.setMode('malformed');
      const e = await failureOf('kyc_aml', screen());
      expect(e).toMatchObject({ cause: 'malformed', attempts: 1 });
      expect(e.raw).toBeDefined();
    }],
  ];
};

export const runKycAmlConformance = (factory: ConformanceFactory<KycAmlPort>): void => register('KYC/AML conformance', factory, kycAmlChecks);
