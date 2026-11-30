import { PortMalformedError, parseDelinquencyFeed } from '@whitebank/contracts';
import type { DelinquencyFeedPort } from '@whitebank/contracts';
import { createDataSource } from '../../data-source';
import { resetAndSeed } from '../../test-support';
import { SimulatedDelinquencyFeed } from '../adapters';
import { SimulatorSwitches } from '../switches';
import type { Check, ConformanceHarness } from './harness';
import { register } from './harness';

const ASOF = '2026-11-30';

/**
 * Written against the port contract and its validator only, so a real delinquency feed adapter can run it too (LND-IH-009).
 * The feed has no in-request retry (a failed load is simply tried again), so an outage is one failed call.
 */
export const feedChecks = (h: ConformanceHarness<DelinquencyFeedPort>): Check[] => [
  ['AC-S8A-27 the feed matches the contract and every loan is labelled simulated', async () => {
    const r = await h.port.getFeed(ASOF);
    expect(parseDelinquencyFeed(r)).toBe(r);
    expect(r.simulated).toBe(true);
    expect(r.loans.length).toBeGreaterThan(0);
    expect(r.loans.every((l) => l.simulated === true && typeof l.source === 'string')).toBe(true);
  }],
  ['AC-S8B-01 a booked loan carries its application and at least one missed installment, a seeded loan carries neither', async () => {
    const { loans } = parseDelinquencyFeed(await h.port.getFeed(ASOF));
    for (const l of loans) {
      if (l.source === 'booked') {
        expect(typeof l.applicationId).toBe('string');
        expect((l.missedInstallments ?? []).length).toBeGreaterThan(0);
      } else {
        expect(l.applicationId).toBeUndefined();
        expect(l.missedInstallments ?? []).toEqual([]);
      }
    }
  }],
  ['AC-S8A-27 the same date gives the same feed every time', async () => {
    expect(await h.port.getFeed(ASOF)).toEqual(await h.port.getFeed(ASOF));
  }],
  ['AC-S8A-27 an outage fails the call', async () => {
    if (!h.setMode) return;
    h.setMode('outage');
    await expect(h.port.getFeed(ASOF)).rejects.toThrow(/outage/);
  }],
  ['AC-S8A-27 a malformed reply fails the contract check with the raw reply', async () => {
    if (!h.setMode) return;
    h.setMode('malformed');
    const raw = await h.port.getFeed(ASOF);
    try {
      parseDelinquencyFeed(raw);
      throw new Error('a malformed feed was accepted');
    } catch (e) {
      expect(e).toBeInstanceOf(PortMalformedError);
      expect((e as PortMalformedError).raw).toBeDefined();
    }
  }],
  ['AC-S8A-27 after the mode is off the feed answers again', async () => {
    if (!h.setMode) return;
    h.setMode('outage');
    h.setMode('off');
    expect(parseDelinquencyFeed(await h.port.getFeed(ASOF)).loans.length).toBeGreaterThan(0);
  }],
];

if (process.env.DATABASE_URL) {
  register('delinquency feed conformance (simulated adapter)', async () => {
    const ds = createDataSource(process.env.DATABASE_URL!);
    await ds.initialize();
    await resetAndSeed(ds);
    const switches = new SimulatorSwitches();
    return {
      port: new SimulatedDelinquencyFeed(ds, switches),
      customerId: '',
      setMode: (m, t) => void switches.set('delinquency_feed', m, t),
      teardown: () => ds.destroy(),
    };
  }, feedChecks);
} else if (process.env.CI === 'true') {
  it('AC-S8A-27 the feed conformance suite needs DATABASE_URL', () => {
    throw new Error('DATABASE_URL is required when CI is true');
  });
} else {
  console.warn('WARNING: DATABASE_URL not set, SKIPPING the delinquency feed conformance suite');
}
