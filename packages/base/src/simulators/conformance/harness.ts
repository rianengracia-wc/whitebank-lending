import { PortUnavailableError } from '@whitebank/contracts';
import type { PortName } from '@whitebank/contracts';
import { IntegrationService } from '../../integration/integration.service';

/** Switch controller a simulator offers; a real adapter has none and the failure checks are left out. */
export interface ModeController {
  setMode(mode: string, times?: number): void;
}

/** What a conformance suite needs from an adapter: the port, optional mode control, and ids it knows. */
export interface ConformanceHarness<P> extends Partial<ModeController> {
  port: P;
  /** An id with a normal file (the bureau, KYC and core suites check determinism on it). */
  customerId: string;
  /** An id that is sanctioned (KYC suite). */
  sanctionedCustomerId?: string;
  relatedPartyCustomerId?: string;
  /** Customers that must not be flagged as related parties (Maria, Joel, Ramon). */
  otherCustomerIds?: string[];
  teardown?: () => Promise<void> | void;
}

export type ConformanceFactory<P> = () => Promise<ConformanceHarness<P>> | ConformanceHarness<P>;

/** One named check; kept as data so a suite can be run directly (to prove a broken adapter fails it) or registered with Jest. */
export type Check = readonly [name: string, run: () => Promise<void>];

/** Short settings so the timeout and retry checks stay fast. */
export const quick = new IntegrationService({ timeoutMs: 30, maxAttempts: 3, backoffMs: 0 });

export async function failureOf(port: PortName, p: Promise<unknown>): Promise<PortUnavailableError> {
  try {
    await p;
  } catch (e) {
    if (e instanceof PortUnavailableError) return e;
    throw e;
  }
  throw new Error(`the ${port} call was expected to fail as unavailable`);
}

export function register<P>(title: string, factory: ConformanceFactory<P>, checks: (h: ConformanceHarness<P>) => Check[]): void {
  describe(title, () => {
    let h: ConformanceHarness<P>;
    beforeAll(async () => {
      h = await factory();
    });
    afterAll(async () => h?.teardown?.());
    afterEach(() => h?.setMode?.('off'));
    // The check list needs the harness, which exists only after beforeAll; build it lazily from stable names.
    const names = checks({ port: undefined as P, customerId: "" }).map((c) => c[0]);
    names.forEach((name, i) => it(name, () => checks(h)[i][1]()));
  });
}
