import type { HistoryEntryDto } from '@whitebank/core/shared';
import { historyLine } from './case-model';

/** What one history entry says, as pure functions: tested without rendering. Money is formatted by the caller's `money`. */

export interface HistoryView {
  actor: string;
  sentence: string;
  /** The recommendation's or decline's reason code and rationale, which the panel collapses beyond two lines. */
  reason: { code: string; rationale: string } | null;
  /** The escalation's amount and the limit it was judged against, already formatted. */
  escalation: { amount: string; limit: string } | null;
  simulated: boolean;
}

const str = (v: unknown): string | null => (typeof v === 'string' && v ? v : null);
const terms = (n: Record<string, unknown>, money: (v: string) => string) => {
  const amount = str(n.amount);
  const tenor = typeof n.tenorMonths === 'number' ? n.tenorMonths : null;
  return amount && tenor ? ` of ${money(amount)} over ${tenor} months` : '';
};

export function historyView(h: HistoryEntryDto, money: (v: string) => string): HistoryView {
  const n = h.note ?? {};
  const code = str(n.reasonCode);
  const rationale = str(n.rationale);
  const reason = code && rationale ? { code, rationale } : null;
  const base = { actor: h.actorName, reason: null, escalation: null, simulated: h.simulated };
  switch (h.action) {
    case 'recommend': {
      const d = n.decision;
      const what = d === 'counter_offer' ? `a counter-offer${terms(n, money)}` : d === 'decline' ? 'declining the application' : 'approving as requested';
      return { ...base, sentence: `Recommended ${what}`, reason };
    }
    case 'approve':
      return { ...base, sentence: `Approved the offer${terms(n, money)}` };
    case 'decline':
      return { ...base, sentence: 'Declined the application', reason };
    case 'escalate': {
      const amount = str(n.amount);
      const limit = str(n.limit);
      return { ...base, sentence: 'Escalated to a higher authority', escalation: amount && limit ? { amount: money(amount), limit: money(limit) } : null };
    }
    default:
      return { ...base, sentence: historyLine(h) };
  }
}
