/** Why a port call failed. Raised by the integration helper after its bounded retry (LND-IH-003, A21). */
export type PortFailureCause = 'outage' | 'timeout' | 'malformed';

export type PortName = 'bureau' | 'kyc_aml' | 'core' | 'delinquency_feed' | 'virus_scan' | 'ocr';

/** A port could not give a usable answer. `attempts` is how many calls were made; `raw` is a malformed reply, kept for the check result. */
export class PortUnavailableError extends Error {
  constructor(
    readonly port: PortName,
    readonly cause: PortFailureCause,
    readonly attempts: number,
    readonly raw?: unknown,
  ) {
    super(`The ${port} port is unavailable (${cause}) after ${attempts} attempt${attempts === 1 ? '' : 's'}`);
    this.name = 'PortUnavailableError';
  }
}

/** A reply did not match its contract. Not retried; the caller turns it into a PortUnavailableError with cause malformed. */
export class PortMalformedError extends Error {
  constructor(
    readonly port: PortName,
    readonly raw: unknown,
    readonly problem: string,
  ) {
    super(`The ${port} reply is malformed: ${problem}`);
    this.name = 'PortMalformedError';
  }
}
