import { parseBureauResult } from '@whitebank/contracts';
import type { BureauPort } from '@whitebank/contracts';
import { Check, ConformanceFactory, ConformanceHarness, failureOf, quick, register } from './harness';

/** Written against the port contract and its validator only, so a real bureau adapter can run it too (LND-IH-009). */
export const bureauChecks = (h: ConformanceHarness<BureauPort>): Check[] => {
  const pull = () => quick.call('bureau', () => h.port.pull(h.customerId), parseBureauResult);
  return [
    ['AC-S3-30 the result matches the contract and is labelled simulated', async () => {
      const r = await h.port.pull(h.customerId);
      expect(parseBureauResult(r)).toBe(r);
      expect(r.simulated).toBe(true);
    }],
    ['AC-S3-30 the same customer gives the same file every time', async () => {
      expect(await h.port.pull(h.customerId)).toEqual(await h.port.pull(h.customerId));
    }],
    ['AC-S3-30 an outage is reported as unavailable after 3 attempts', async () => {
      if (!h.setMode) return;
      h.setMode('outage');
      expect(await failureOf('bureau', pull())).toMatchObject({ cause: 'outage', attempts: 3 });
    }],
    ['AC-S3-30 a timeout is reported as unavailable after 3 attempts', async () => {
      if (!h.setMode) return;
      h.setMode('timeout');
      expect(await failureOf('bureau', pull())).toMatchObject({ cause: 'timeout', attempts: 3 });
    }],
    ['AC-S3-30 a malformed reply is reported as unavailable after 1 attempt with the raw reply', async () => {
      if (!h.setMode) return;
      h.setMode('malformed');
      const e = await failureOf('bureau', pull());
      expect(e).toMatchObject({ cause: 'malformed', attempts: 1 });
      expect(e.raw).toBeDefined();
    }],
    ['AC-S3-30 after the mode is off the same call returns the file again', async () => {
      if (!h.setMode) return;
      h.setMode('outage');
      h.setMode('off');
      expect(await h.port.pull(h.customerId)).toMatchObject({ simulated: true });
    }],
  ];
};

export const runBureauConformance = (factory: ConformanceFactory<BureauPort>): void => register('bureau conformance', factory, bureauChecks);
