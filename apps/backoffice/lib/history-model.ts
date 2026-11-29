import type { HistoryEntryDto } from '@whitebank/core/shared';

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

const WORDS: Record<string, string> = {
  Submitted: 'Submitted the application',
  accept_offer: 'Marked the offer accepted',
  prepare_booking: 'Prepared the booking, waiting for approval',
  approve_booking: 'Approved the booking',
  'Decided: auto-approved': 'Auto-approved by the rules',
  'Decided: referred': 'Referred for review',
  'Decided: declined': 'Declined by the rules',
};

/** These sentences already say where the case went. */
const STATUS_IN_WORDS: Record<string, true> = { 'Decided: auto-approved': true, 'Decided: referred': true, 'Decided: declined': true, prepare_booking: true };

/** The actor is shown beside the sentence, so the sentence never repeats the name. */
function plain(h: HistoryEntryDto): string {
  const what = WORDS[h.action] ?? h.action;
  const moved = !(h.action in STATUS_IN_WORDS) && h.toStatus && h.fromStatus !== h.toStatus && !what.toLowerCase().includes(h.toStatus.toLowerCase()) && h.action !== 'Submitted';
  return moved ? `${what}, now ${h.toStatus}` : what;
}

export function historyView(h: HistoryEntryDto, money: (v: string) => string): HistoryView {
  const n = h.note ?? {};
  const code = str(n.reasonCode);
  const rationale = str(n.rationale);
  const reason = code && rationale ? { code, rationale } : null;
  const system = h.actorType === 'system';
  const base = { actor: system ? 'System (simulated)' : h.actorName, reason: null, escalation: null, simulated: h.simulated && !system };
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
      return { ...base, sentence: plain(h) };
  }
}
