import { redactForRole } from './redact';
import { ROLES } from './roles';
import type { DecisionDto, HistoryEntryDto } from './dto';

const decision: DecisionDto = {
  id: 'd1', applicationId: 'a1', ruleSetVersion: 'v2', scorecardVersion: 'v1', outcome: 'decline', score: null, grade: null, band: null,
  ruleResults: [{ rule: 'sanctions', passed: false }],
  factorPoints: [],
  reasonCodes: [{ code: 'KO_SANCTIONS', staffText: 'Sanctions screening returned a hit', borrowerText: 'We are unable to approve this application based on our lending criteria.' }],
  inputs: { applicantName: 'Ramon Cruz', age: 38, monthlyIncome: '55000.00', employmentYears: 5, bureau: { file: 'full', monthlyObligations: '16200.00', delinquencies12m: 0, creditHistoryYears: 6, existingDefault: false }, kycCleared: false, bureauConsulted: true, kycConsulted: true },
  simulated: true, createdAt: '2026-11-29T00:00:00Z',
};
const history: HistoryEntryDto[] = [
  { id: '1', applicationId: 'a1', actorType: 'system', actorName: 'system', action: 'Decided: declined', fromStatus: 'Submitted', toStatus: 'Declined', note: { reasonCodes: ['KO_SANCTIONS'] }, simulated: true, createdAt: 'x' },
  { id: '2', applicationId: 'a1', actorType: 'system', actorName: 'system', action: 'Escalated to Compliance', fromStatus: 'Declined', toStatus: 'Declined', note: { rule: 'sanctions' }, simulated: true, createdAt: 'x' },
];

describe('redactForRole', () => {
  it.each(ROLES.filter((r) => r !== 'compliance'))('AC-S3-19 %s sees no sanctions detail of an escalated case', (role) => {
    const out = JSON.stringify(redactForRole(role, true, { decision, history }));
    expect(out).not.toMatch(/KO_SANCTIONS|sanction|screening/i);
    expect(out).toContain('We are unable to approve this application');
  });

  it('AC-S3-19 Compliance sees the stored view unchanged', () => {
    const v = { decision, history };
    expect(redactForRole('compliance', true, v)).toBe(v);
  });

  it('a case that is not escalated is returned unchanged for every role', () => {
    const v = { decision, history };
    for (const r of ROLES) expect(redactForRole(r, false, v)).toBe(v);
  });

  it('does not change what it is given', () => {
    redactForRole('loan_officer', true, { decision, history });
    expect(decision.reasonCodes[0].code).toBe('KO_SANCTIONS');
    expect(history[0].note).not.toBeNull();
  });
});
