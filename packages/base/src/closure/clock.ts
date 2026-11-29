/** The time source of the expiry sweep, so a test can stand just before or at an expiry instant (AC-S2B-15). */
export interface Clock {
  now(): Date;
}

export const CLOCK = Symbol('CLOCK');

export const systemClock: Clock = { now: () => new Date() };
