import { Inject, Injectable } from '@nestjs/common';
import { PortMalformedError, PortUnavailableError } from '@whitebank/contracts';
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
 * or a timeout, a reply check, and a PortUnavailableError with the attempt count at the end.
 */
@Injectable()
export class IntegrationService {
  constructor(@Inject(INTEGRATION_SETTINGS) readonly settings: IntegrationSettings) {}

  async call<T>(
    port: PortName,
    fn: () => Promise<unknown>,
    validate?: (reply: unknown) => T,
    onAttemptFailed?: (failure: AttemptFailure) => void,
  ): Promise<T> {
    const { timeoutMs, maxAttempts, backoffMs } = this.settings;
    for (let attempt = 1; ; attempt++) {
      let cause: PortFailureCause;
      try {
        const reply = await this.withTimeout(fn, timeoutMs);
        return validate ? validate(reply) : (reply as T);
      } catch (e) {
        if (e instanceof PortMalformedError) {
          onAttemptFailed?.({ attempt, cause: 'malformed' });
          throw new PortUnavailableError(port, 'malformed', attempt, e.raw);
        }
        // A defect in our own code or a database error is not an outage: retrying it would hide it (and a failed SQL
        // statement has already aborted the caller's transaction). Everything else a port throws counts as an outage.
        if (e !== TIMED_OUT && isDefect(e)) throw e;
        cause = e === TIMED_OUT ? 'timeout' : 'outage';
      }
      onAttemptFailed?.({ attempt, cause });
      if (attempt >= maxAttempts) throw new PortUnavailableError(port, cause, attempt);
      const pause = backoffMs * 2 ** (attempt - 1); // 200 then 400 ms by default
      if (pause > 0) await new Promise((r) => setTimeout(r, pause));
    }
  }

  private async withTimeout(fn: () => Promise<unknown>, ms: number): Promise<unknown> {
    let timer: NodeJS.Timeout | undefined;
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(TIMED_OUT), ms);
    });
    try {
      return await Promise.race([fn(), timeout]);
    } finally {
      clearTimeout(timer);
    }
  }
}

const TIMED_OUT = Symbol('timed out');

function isDefect(e: unknown): boolean {
  return e instanceof TypeError || e instanceof RangeError || e instanceof ReferenceError || e instanceof SyntaxError || (e as { name?: string })?.name === 'QueryFailedError';
}
