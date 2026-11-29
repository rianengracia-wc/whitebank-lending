import { diffRuleSets, validateDraftChanges, type EditableRuleSet } from './rulesets';
import { ROLES, ROLE_ACTIONS, can } from './roles';

const RINA = '00000000-0000-4000-8000-000000000001';
const base: EditableRuleSet = { bands: { approveMin: 700, referMin: 600, maxAutoAmount: '150000.00' }, authorityLimits: { [RINA]: '1000000.00' } };
const approvers = new Set([RINA]);
const errorsOf = (body: unknown) => {
  const r = validateDraftChanges(body, base, approvers);
  return r.ok ? [] : r.errors.map((e) => e.field);
};

describe('AC-S9A-02 draft validation', () => {
  it('accepts changed bands and limits and keeps the untouched group from the base', () => {
    const r = validateDraftChanges({ bands: { approveMin: 710, referMin: 610, maxAutoAmount: '200000' } }, base, approvers);
    expect(r).toEqual({ ok: true, value: { bands: { approveMin: 710, referMin: 610, maxAutoAmount: '200000.00' }, authorityLimits: base.authorityLimits } });
  });

  it('rejects anything but bands and authorityLimits', () => {
    expect(errorsOf({ knockouts: {}, scorecard: {}, reasonCodes: {} })).toEqual(['knockouts', 'scorecard', 'reasonCodes']);
    expect(errorsOf({ bands: { approveMin: 700, referMin: 600, maxAutoAmount: '1.00', extra: 1 } })).toEqual(['bands.extra']);
    expect(errorsOf('x')).toEqual(['body']);
  });

  it('rejects approve minimum below refer minimum, non-integer scores and bad money', () => {
    expect(errorsOf({ bands: { approveMin: 590, referMin: 600, maxAutoAmount: '1.00' } })).toEqual(['bands.approveMin']);
    expect(errorsOf({ bands: { approveMin: 700.5, referMin: 600, maxAutoAmount: '1.00' } })).toEqual(['bands.approveMin']);
    expect(errorsOf({ bands: { approveMin: 700, referMin: 600, maxAutoAmount: 150000 } })).toEqual(['bands.maxAutoAmount']);
  });

  it('rejects negative, zero, three-decimal and number limits, and limits for non-approvers', () => {
    expect(errorsOf({ authorityLimits: { [RINA]: '-1.00' } })).toEqual([`authorityLimits.${RINA}`]);
    expect(errorsOf({ authorityLimits: { [RINA]: '0.00' } })).toEqual([`authorityLimits.${RINA}`]);
    expect(errorsOf({ authorityLimits: { [RINA]: '1000000.555' } })).toEqual([`authorityLimits.${RINA}`]);
    expect(errorsOf({ authorityLimits: { [RINA]: 5 } })).toEqual([`authorityLimits.${RINA}`]);
    expect(errorsOf({ authorityLimits: { 'not-an-approver': '10.00' } })).toEqual(['authorityLimits.not-an-approver']);
    expect(errorsOf({ authorityLimits: {} })).toEqual(['authorityLimits']);
  });
});

describe('AC-S9A-21 effective date', () => {
  const NOW = new Date('2026-11-29T00:00:00.000Z');
  const check = (effectiveFrom: unknown) => validateDraftChanges({ effectiveFrom }, base, approvers, NOW);

  it('passes a future date through as an ISO instant, and null to clear it', () => {
    expect(check('2026-12-05T09:00:00+08:00')).toEqual({ ok: true, value: { ...base, effectiveFrom: '2026-12-05T01:00:00.000Z' } });
    expect(check(null)).toEqual({ ok: true, value: { ...base, effectiveFrom: null } });
  });
  it('leaves it out when the body has none', () => {
    expect(validateDraftChanges({}, base, approvers, NOW)).toEqual({ ok: true, value: base });
  });
  it('rejects a past or present date, text that is not a date-time, a bare date and a number', () => {
    for (const bad of ['2026-11-28T09:00:00Z', '2026-11-29T00:00:00.000Z', 'next week', '2026-12-05', 1796000000000, {}]) {
      const r = check(bad);
      expect(r.ok).toBe(false);
      expect(r.ok ? [] : r.errors.map((e) => e.field)).toEqual(['effectiveFrom']);
    }
  });
});

describe('AC-S9A-04 diff', () => {
  it('lists only changed fields with old and new values', () => {
    const draft: EditableRuleSet = { bands: { ...base.bands, maxAutoAmount: '200000.00' }, authorityLimits: { [RINA]: '500000.00', other: '1.00' } };
    expect(diffRuleSets(base, draft)).toEqual([
      { field: 'bands.maxAutoAmount', from: '150000.00', to: '200000.00' },
      { field: `authorityLimits.${RINA}`, from: '1000000.00', to: '500000.00' },
      { field: 'authorityLimits.other', from: null, to: '1.00' },
    ]);
    expect(diffRuleSets(base, base)).toEqual([]);
  });
});

describe('AC-S9A-16 rule-set roles', () => {
  it('only the credit risk manager and tenant administrator manage rule sets, and hold no other action', () => {
    expect(ROLES.filter((r) => can(r, 'manage_rulesets'))).toEqual(['credit_risk_manager', 'tenant_admin']);
    expect(ROLE_ACTIONS.credit_risk_manager).toEqual(['manage_rulesets']);
    expect(ROLE_ACTIONS.tenant_admin).toEqual(['manage_rulesets']);
  });
});
