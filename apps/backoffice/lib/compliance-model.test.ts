import { describe, expect, it } from 'vitest';
import { ROLES } from '@whitebank/core/shared';
import { READ_ONLY_BANNER, caseSections, complianceQueueHeading, complianceRowView, readOnlyBanner } from './compliance-model';

describe('compliance model', () => {
  it('AC-S3-18 a read-only case shows a banner and offers no action to anyone', () => {
    expect(readOnlyBanner({ readOnly: true })).toBe(READ_ONLY_BANNER);
    expect(readOnlyBanner({ readOnly: false })).toBeNull();
    for (const role of ROLES) expect(caseSections(role, { readOnly: true }).actions).toBe(false);
    expect(caseSections('loan_officer', { readOnly: false }).actions).toBe(true);
  });

  it('AC-S3-19 only Compliance sees the sanctions detail, and the banner never says why', () => {
    for (const role of ROLES) expect(caseSections(role, { readOnly: true }).sanctionsDetail).toBe(role === 'compliance');
    expect(caseSections('compliance', { readOnly: false }).sanctionsDetail).toBe(false);
    expect(READ_ONLY_BANNER).not.toMatch(/sanction|screening/i);
  });

  it('AC-S3-33 the queue heading and the row label', () => {
    expect(complianceQueueHeading(0)).toBe('No escalated cases');
    expect(complianceQueueHeading(1)).toBe('1 escalated case');
    expect(complianceQueueHeading(3)).toBe('3 escalated cases');
    expect(complianceRowView({ applicationId: 'a1', applicantName: 'Ramon Cruz', amount: '50000.00', tenorMonths: 12, escalatedAt: '2026-11-29T00:00:00Z' }).label).toBe('Escalated to Compliance');
  });
});
