import { Inject, Injectable } from '@nestjs/common';
import type { PortFailureCause, PortName } from '@whitebank/contracts';

export const INTEGRATION_SETTINGS = Symbol('INTEGRATION_SETTINGS');

/** Per-call timeout, attempts in all and the pause before the next attempt (A21, A43). */
export interface IntegrationSettings {
  timeoutMs: number;
  maxAttempts: number;
  backoffMs: number;
}

export interface AttemptFailure {
  attempt: number;
  cause: PortFailureCause;
}

/**
 * The one way a feature module calls a port (ADR-002 R1, design D1): a timeout per call, a bounded retry for an outage
 * or a timeout, a reply check, and a PortUnavailableError with the attempt count at the end. The body arrives in task 2.1;
 * this is the frozen interface and a single pass-through attempt.
 */
@Injectable()
export class IntegrationService {
  constructor(@Inject(INTEGRATION_SETTINGS) readonly settings: IntegrationSettings) {}

  async call<T>(
    _port: PortName,
    fn: () => Promise<unknown>,
    validate?: (reply: unknown) => T,
    _onAttemptFailed?: (failure: AttemptFailure) => void,
  ): Promise<T> {
    const reply = await fn();
    return validate ? validate(reply) : (reply as T);
  }
}
