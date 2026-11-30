import { NotFoundException } from '@nestjs/common';
import { ValidationFailedException } from '@whitebank/core';
import { SimulatorSwitches } from './switches';

describe('SimulatorSwitches', () => {
  it('AC-S3-29 a rejected change leaves the state as it was', () => {
    const s = new SimulatorSwitches();
    s.set('bureau', 'outage');
    expect(() => s.set('bureau', 'explode')).toThrow(ValidationFailedException);
    expect(() => s.set('bureau', 'failure_after_commit')).toThrow(ValidationFailedException);
    expect(() => s.set('bureau', 'outage', 0)).toThrow(ValidationFailedException);
    expect(() => s.set('bureau', 'outage', 'two')).toThrow(ValidationFailedException);
    expect(() => s.set('payments', 'outage')).toThrow(NotFoundException);
    expect(s.snapshot().bureau).toEqual({ mode: 'outage', remaining: null });
    expect(s.snapshot().kyc_aml.mode).toBe('off');
  });

  it('AC-S3-29 the field of a bad mode is named', () => {
    try {
      new SimulatorSwitches().set('core', 'banana');
      throw new Error('should have thrown');
    } catch (e) {
      expect((e as ValidationFailedException).errors[0].field).toBe('mode');
    }
  });

  it('AC-S3-07 a counted mode applies to that many calls and then clears itself', () => {
    const s = new SimulatorSwitches();
    s.set('bureau', 'outage', 2);
    expect([s.take('bureau'), s.take('bureau'), s.take('bureau')]).toEqual(['outage', 'outage', 'off']);
    expect(s.snapshot().bureau).toEqual({ mode: 'off', remaining: null });
  });

  it('only the core has failure after commit, and reset clears every switch', () => {
    const s = new SimulatorSwitches();
    s.set('core', 'failure_after_commit');
    s.reset();
    expect(s.snapshot().core.mode).toBe('off');
  });
});
