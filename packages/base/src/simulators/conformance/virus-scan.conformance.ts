import { parseVirusScanResult } from '@whitebank/contracts';
import type { VirusScanPort } from '@whitebank/contracts';
import { Check, ConformanceFactory, ConformanceHarness, failureOf, quick, register } from './harness';

const EICAR = 'X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*';

/** Written against the port contract and its validator only, so a real scanner adapter can run it too. */
export const virusScanChecks = (h: ConformanceHarness<VirusScanPort>): Check[] => {
  const scan = () => quick.call('virus_scan', () => h.port.scan(Buffer.from('hello')), parseVirusScanResult);
  return [
    ['AC-S5A-06 a clean file gives a clean verdict that matches the contract and is labelled simulated', async () => {
      const r = await h.port.scan(Buffer.from('hello'));
      expect(parseVirusScanResult(r)).toBe(r);
      expect(r).toMatchObject({ verdict: 'clean', simulated: true });
    }],
    ['AC-S5A-06 the EICAR test file is infected and names the signature', async () => {
      const r = await h.port.scan(Buffer.from(`pad ${EICAR} pad`));
      expect(parseVirusScanResult(r)).toBe(r);
      expect(r).toMatchObject({ verdict: 'infected', signature: 'EICAR-Test-File', simulated: true });
    }],
    ['AC-S5A-07 an outage is reported as unavailable after 3 attempts', async () => {
      if (!h.setMode) return;
      h.setMode('outage');
      expect(await failureOf('virus_scan', scan())).toMatchObject({ cause: 'outage', attempts: 3 });
    }],
    ['AC-S5A-07 a timeout is reported as unavailable after 3 attempts', async () => {
      if (!h.setMode) return;
      h.setMode('timeout');
      expect(await failureOf('virus_scan', scan())).toMatchObject({ cause: 'timeout', attempts: 3 });
    }],
    ['AC-S5A-07 a malformed reply is reported as unavailable after 1 attempt with the raw reply', async () => {
      if (!h.setMode) return;
      h.setMode('malformed');
      const e = await failureOf('virus_scan', scan());
      expect(e).toMatchObject({ cause: 'malformed', attempts: 1 });
      expect(e.raw).toBeDefined();
    }],
  ];
};

export const runVirusScanConformance = (factory: ConformanceFactory<VirusScanPort>): void => register('Virus scan conformance', factory, virusScanChecks);
