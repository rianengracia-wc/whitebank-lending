import { PortMalformedError, PortUnavailableError, parseBureauResult } from '@whitebank/contracts';
import { SEED_IDS } from '../seed-data';
import { SimulatedBureau } from '../simulators/adapters';
import { SimulatorSwitches } from '../simulators/switches';
import { IntegrationService } from './integration.service';

const make = (timeoutMs = 50) => {
  const switches = new SimulatorSwitches();
  const bureau = new SimulatedBureau(switches);
  const service = new IntegrationService({ timeoutMs, maxAttempts: 3, backoffMs: 0 });
  const pull = (failures?: unknown[]) =>
    service.call('bureau', () => bureau.pull(SEED_IDS.mariaCustomer), parseBureauResult, (f) => failures?.push(f));
  return { switches, pull, service };
};

const failure = async (p: Promise<unknown>): Promise<PortUnavailableError> => {
  try {
    await p;
  } catch (e) {
    return e as PortUnavailableError;
  }
  throw new Error('expected the call to fail');
};

describe('IntegrationService.call', () => {
  it('AC-S3-05 a call that exceeds the timeout is attempted 3 times, then fails as unavailable', async () => {
    const { switches, pull } = make();
    switches.set('bureau', 'timeout');
    const failures: unknown[] = [];
    const e = await failure(pull(failures));
    expect(e).toBeInstanceOf(PortUnavailableError);
    expect(e).toMatchObject({ port: 'bureau', cause: 'timeout', attempts: 3 });
    expect(failures).toEqual([1, 2, 3].map((attempt) => ({ attempt, cause: 'timeout' })));
  });

  it('AC-S3-05 an outage that outlasts the bound makes exactly 3 attempts', async () => {
    const { switches, pull } = make();
    switches.set('bureau', 'outage');
    expect(await failure(pull())).toMatchObject({ cause: 'outage', attempts: 3 });
  });

  it('AC-S3-05 the pause doubles between attempts', async () => {
    jest.useFakeTimers();
    try {
      const service = new IntegrationService({ timeoutMs: 50, maxAttempts: 3, backoffMs: 200 });
      const times: number[] = [];
      const p = failure(
        service.call('bureau', async () => {
          times.push(Date.now());
          throw new Error('down');
        }),
      );
      await jest.advanceTimersByTimeAsync(700);
      await p;
      expect(times.map((t) => t - times[0])).toEqual([0, 200, 600]);
    } finally {
      jest.useRealTimers();
    }
  });

  it('AC-S3-05 a defect or a database error is rethrown at once, not retried as an outage', async () => {
    const service = new IntegrationService({ timeoutMs: 50, maxAttempts: 3, backoffMs: 0 });
    let calls = 0;
    await expect(service.call('core', async () => { calls++; throw new TypeError('bug'); })).rejects.toBeInstanceOf(TypeError);
    const dbError = Object.assign(new Error('relation missing'), { name: 'QueryFailedError' });
    await expect(service.call('core', async () => { calls++; throw dbError; })).rejects.toBe(dbError);
    expect(calls).toBe(2);
  });

  it('AC-S3-07 an outage for 2 calls lets the third attempt succeed', async () => {
    const { switches, pull } = make();
    switches.set('bureau', 'outage', 2);
    const failures: unknown[] = [];
    expect(await pull(failures)).toMatchObject({ file: 'full', simulated: true });
    expect(failures).toHaveLength(2);
    expect(switches.snapshot().bureau).toEqual({ mode: 'off', remaining: null });
  });

  it('AC-S3-06 a malformed reply is not retried and the raw reply is kept', async () => {
    const { switches, pull } = make();
    switches.set('bureau', 'malformed');
    const e = await failure(pull());
    expect(e).toMatchObject({ cause: 'malformed', attempts: 1 });
    expect(e.raw).toBe('not a bureau file');
  });

  it('AC-S3-06 a reply with a wrong or missing field is rejected as malformed and a valid one passes', () => {
    const ok = { file: 'full', monthlyObligations: '1.00', existingDefault: false, delinquencies12m: 0, creditHistoryYears: 1, simulated: true };
    expect(parseBureauResult(ok)).toBe(ok);
    for (const bad of [{ ...ok, file: 'banana' }, { ...ok, monthlyObligations: undefined }, { ...ok, monthlyObligations: 5 }]) {
      expect(() => parseBureauResult(bad)).toThrow(PortMalformedError);
    }
  });

  it('AC-S3-05 a call without a validator returns the reply as it is', async () => {
    const { service } = make();
    expect(await service.call('core', async () => 'x')).toBe('x');
  });
});
