import { describe, expect, it } from 'vitest';
import type { QueueRowDto } from '@whitebank/core/shared';
import { isAboveLimitHeadroom, recommendedTerms } from './approval-model';

const row = (over: Partial<QueueRowDto> = {}): QueueRowDto => ({
  applicationId: 'a', applicantName: 'Joel', amount: '200000.00', tenorMonths: 36, status: 'Recommended', primaryTrigger: null, referredAt: null,
  recommendation: { decision: 'counter_offer', amount: '120000.00', tenorMonths: 24, reasonCode: 'OV', authorName: 'Paolo Tan' },
  override: true, headroom: '880000.00', ...over,
});

describe('AC-F2-24 approver queue logic', () => {
  it('uses the counter-offer terms, else the request', () => {
    expect(recommendedTerms(row())).toEqual({ amount: '120000.00', tenorMonths: 24 });
    expect(recommendedTerms(row({ recommendation: { decision: 'approve', amount: null, tenorMonths: null, reasonCode: 'OV', authorName: 'P' } }))).toEqual({ amount: '200000.00', tenorMonths: 36 });
  });
  it('a negative headroom is above the limit', () => {
    expect(isAboveLimitHeadroom('-100.00')).toBe(true);
    expect(isAboveLimitHeadroom('880000.00')).toBe(false);
    expect(isAboveLimitHeadroom(null)).toBe(false);
  });
});

import { application } from '../../test-support';
import { decidedTerms, escalationFacts } from './approval-model';

describe('AC-F2-13 escalation facts', () => {
  const counter = { id: 'r', applicationId: 'a', decisionRecordId: 'd', decision: 'counter_offer' as const, amount: '120000.00', tenorMonths: 24, reasonCode: 'OV', rationale: 'x', authorId: 'u1', authorName: 'P', createdAt: '' };
  it('decides on the counter-offer terms', () => {
    expect(decidedTerms(application({ recommendation: counter })).tenorMonths).toBe(24);
    expect(decidedTerms(application()).amount).toBe('150000.00');
  });
  it('uses the recorded escalation, else the amount and her limit', () => {
    const approval = { id: 'x', applicationId: 'a', decisionRecordId: 'd', outcome: 'escalated' as const, approverId: 'u2', approverName: 'R', amount: '1000100.00', limit: '1000000.00', reasonCode: null, rationale: null, borrowerText: null, createdAt: '' };
    expect(escalationFacts(application({ approval }))).toEqual({ amount: '1000100.00', limit: '1000000.00' });
    expect(escalationFacts(application({ recommendation: counter, authorityLimit: '100000.00' }))).toEqual({ amount: '120000.00', limit: '100000.00' });
    expect(escalationFacts(application())).toBeNull();
  });
});

describe('limitWords', () => {
  it('says within or above the limit without the amount', async () => {
    const { limitWords } = await import('./approval-model');
    expect(limitWords('880000.00')).toBe('Within your limit');
    expect(limitWords('-100.00')).toBe('Above your limit');
    expect(limitWords(null)).toBeNull();
  });
});
