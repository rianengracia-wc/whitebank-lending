import { describe, expect, it } from 'vitest';
import type { HistoryEntryDto } from '@whitebank/core/shared';
import { historyView } from './history-model';

const money = (v: string) => `PHP ${v}`;
const entry = (over: Partial<HistoryEntryDto>): HistoryEntryDto => ({
  id: 'h', applicationId: 'a', actorType: 'user', actorName: 'Paolo Tan', action: 'recommend', fromStatus: 'Referred', toStatus: 'Recommended',
  note: null, simulated: false, createdAt: '2026-11-28T01:00:00.000Z', ...over,
});

describe('AC-F2-21 history wording', () => {
  it('words a counter-offer recommendation with its terms, reason and rationale', () => {
    const v = historyView(entry({ note: { decision: 'counter_offer', amount: '120000.00', tenorMonths: 36, reasonCode: 'OV-INCOME', rationale: 'Stable income for years' } }), money);
    expect(v.sentence).toBe('Recommended a counter-offer of PHP 120000.00 over 36 months');
    expect(v.reason).toEqual({ code: 'OV-INCOME', rationale: 'Stable income for years' });
  });
  it('carries the amount and the limit of an escalation', () => {
    const v = historyView(entry({ action: 'escalate', actorName: 'Rina Aquino', note: { amount: '1000100.00', limit: '1000000.00' } }), money);
    expect(v.escalation).toEqual({ amount: 'PHP 1000100.00', limit: 'PHP 1000000.00' });
  });
  it('words the other steps without repeating the actor and keeps the simulated flag', () => {
    const sys = historyView(entry({ action: 'Decided: referred', actorType: 'system', actorName: 'System', fromStatus: 'Submitted', toStatus: 'Referred', simulated: true }), money);
    expect(sys.sentence).toBe('Referred for review');
    expect(sys.actor).toBe('System (simulated)');
    expect(sys.simulated).toBe(false); // the actor name already says it
    expect(historyView(entry({ action: 'Submitted', fromStatus: 'Submitted', toStatus: 'Submitted' }), money).sentence).toBe('Submitted the application');
    expect(historyView(entry({ action: 'prepare_booking', fromStatus: 'Offer accepted', toStatus: 'Pending booking approval' }), money).sentence).toBe('Prepared the booking, waiting for approval');
    expect(historyView(entry({ action: 'accept_offer', fromStatus: 'Approved', toStatus: 'Offer accepted' }), money).sentence).toBe('Marked the offer accepted');
  });
});
