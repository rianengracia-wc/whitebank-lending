import { Injectable, NotFoundException } from '@nestjs/common';
import { MODES_FOR, SIMULATOR_NAMES, ValidationFailedException } from '@whitebank/core';
import type { SimulatorMode, SimulatorName, SimulatorState, SimulatorStateDto } from '@whitebank/core';

const OFF: SimulatorState = { mode: 'off', remaining: null };

/**
 * The failure switches of the three simulated ports (ADR-002 R3, design D4). In memory: per API process, reset on restart.
 * shortcut: one instance, no persistence; upgrade to a table if more than one API instance runs (A11).
 */
@Injectable()
export class SimulatorSwitches {
  private state = new Map<SimulatorName, SimulatorState>(SIMULATOR_NAMES.map((n) => [n, { ...OFF }]));

  snapshot(): SimulatorStateDto {
    return Object.fromEntries(SIMULATOR_NAMES.map((n) => [n, { ...this.state.get(n)! }])) as SimulatorStateDto;
  }

  /** Validates and sets one switch; the current state stays as it was when anything is invalid (AC-S3-29). */
  set(name: string, mode: unknown, times?: unknown): SimulatorState {
    if (!(SIMULATOR_NAMES as readonly string[]).includes(name)) throw new NotFoundException(`There is no simulator switch named "${name}".`);
    const n = name as SimulatorName;
    const errors: { field: string; message: string }[] = [];
    if (typeof mode !== 'string' || !(MODES_FOR[n] as readonly string[]).includes(mode)) {
      errors.push({ field: 'mode', message: `must be one of: ${MODES_FOR[n].join(', ')}` });
    }
    if (times !== undefined && (!Number.isInteger(times) || (times as number) < 1)) {
      errors.push({ field: 'times', message: 'must be a whole number of calls, 1 or more' });
    }
    if (errors.length > 0) throw new ValidationFailedException(errors);
    const next: SimulatorState = { mode: mode as SimulatorMode, remaining: mode === 'off' ? null : ((times as number | undefined) ?? null) };
    this.state.set(n, next);
    return { ...next };
  }

  /** The mode that applies to this call; a counted mode uses one call and clears itself when none are left. */
  take(name: SimulatorName): SimulatorMode {
    const s = this.state.get(name)!;
    if (s.mode === 'off') return 'off';
    const mode = s.mode;
    if (s.remaining !== null) {
      s.remaining -= 1;
      if (s.remaining <= 0) this.state.set(name, { ...OFF });
    }
    return mode;
  }

  reset(): void {
    for (const n of SIMULATOR_NAMES) this.state.set(n, { ...OFF });
  }
}
