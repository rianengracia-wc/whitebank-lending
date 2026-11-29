import { describe, expect, it } from 'vitest';
import { REASON_MAX, reasonError } from './closure-form';

describe('reasonError', () => {
  it('AC-S2B-05 refuses a blank or too long reason and accepts one up to the limit', () => {
    expect(reasonError('')).toBe('Write the reason for closing this case');
    expect(reasonError('   \n ')).toBe('Write the reason for closing this case');
    expect(reasonError('x'.repeat(REASON_MAX + 1))).toMatch(/Keep it under 500/);
    expect(reasonError('x'.repeat(REASON_MAX))).toBeNull();
    expect(reasonError(' Borrower found another lender ')).toBeNull();
  });
});
