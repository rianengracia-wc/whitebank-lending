import { describe, expect, it } from 'vitest';
import { statusTone } from './status';

describe('statusTone', () => {
  it('maps each status to a tone and an unknown status to neutral', () => {
    expect(statusTone('Booked')).toBe('success');
    expect(statusTone('Declined')).toBe('danger');
    expect(statusTone('Referred')).toBe('warning');
    expect(statusTone('Pending booking approval')).toBe('warning');
    expect(statusTone('Auto-approved')).toBe('info');
    expect(statusTone('Something new')).toBe('neutral');
  });
});