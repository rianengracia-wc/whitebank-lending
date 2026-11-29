/** The simulator failure switches (ADR-002 R3). Changed only by the demo operator, only in demo mode (A23, A40). */
export const SIMULATOR_NAMES = ['bureau', 'kyc_aml', 'core', 'delinquency_feed', 'virus_scan', 'ocr'] as const;
export type SimulatorName = (typeof SIMULATOR_NAMES)[number];

export const SIMULATOR_MODES = ['off', 'outage', 'timeout', 'malformed', 'failure_after_commit'] as const;
export type SimulatorMode = (typeof SIMULATOR_MODES)[number];

/** Modes each switch accepts: failure after commit exists on the core only. */
export const MODES_FOR: Record<SimulatorName, readonly SimulatorMode[]> = {
  bureau: ['off', 'outage', 'timeout', 'malformed'],
  kyc_aml: ['off', 'outage', 'timeout', 'malformed'],
  core: ['off', 'outage', 'timeout', 'malformed', 'failure_after_commit'],
  // S8a: the delinquency feed has no timeout or commit mode (a failed load is retried by the next load).
  delinquency_feed: ['off', 'outage', 'malformed'],
  virus_scan: ['off', 'outage', 'timeout', 'malformed'],
  ocr: ['off', 'outage', 'timeout', 'malformed'],
};

export interface SimulatorState {
  mode: SimulatorMode;
  /** Calls left before the mode clears itself; null means until it is changed. */
  remaining: number | null;
}

export type SimulatorStateDto = Record<SimulatorName, SimulatorState>;

export interface SetSimulatorBody {
  mode: string;
  times?: number;
}
