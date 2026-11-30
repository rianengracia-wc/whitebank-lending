import { describe, expect, it } from 'vitest';
import { navItemsFor } from './nav';
import { homeFor } from '../server';
import { statusTone } from './status';

describe('navigation and landing for the S3 roles', () => {
  it('AC-S3-33 loan ops and the supervisor get the Booking failed queue, and nobody else does', () => {
    for (const role of ['loan_ops', 'loan_ops_supervisor'] as const) expect(navItemsFor(role).map((i) => i.href)).toContain('/booking-failed');
    for (const role of ['loan_officer', 'approver', 'compliance', 'demo_operator'] as const) expect(navItemsFor(role).map((i) => i.href)).not.toContain('/booking-failed');
  });

  it('AC-S3-33 Compliance has only the Compliance queue and lands on it; the demo operator has no navigation', () => {
    expect(navItemsFor('compliance').map((i) => i.href)).toEqual(['/compliance']);
    expect(homeFor('compliance')).toBe('/compliance');
    expect(navItemsFor('demo_operator')).toEqual([]);
    expect(homeFor('demo_operator')).toBe('/demo');
  });

  it('AC-RPT-11 only the supervisor gets the Reports entry, and still lands on the booking queue', () => {
    expect(navItemsFor('loan_ops_supervisor').map((i) => i.href)).toContain('/reports');
    for (const role of ['loan_officer', 'approver', 'loan_ops', 'compliance', 'demo_operator'] as const) expect(navItemsFor(role).map((i) => i.href)).not.toContain('/reports');
    expect(homeFor('loan_ops_supervisor')).toBe('/booking');
  });

  it('Booking failed is shown in the danger tone, in words as well', () => {
    expect(statusTone('Booking failed')).toBe('danger');
  });
});

describe('navigation for the rule-set roles', () => {
  it('AC-S9A-17 only the credit risk manager and tenant administrator have the Rule sets entry, and nothing else', () => {
    for (const role of ['credit_risk_manager', 'tenant_admin'] as const) expect(navItemsFor(role).map((i) => i.href)).toEqual(['/rulesets']);
    for (const role of ['loan_officer', 'approver', 'loan_ops', 'loan_ops_supervisor', 'compliance', 'demo_operator'] as const) {
      expect(navItemsFor(role).map((i) => i.href)).not.toContain('/rulesets');
    }
  });
});
