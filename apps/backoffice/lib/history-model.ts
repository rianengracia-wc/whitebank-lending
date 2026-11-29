import { DOCUMENT_TYPE_LABELS, type DocumentType, type HistoryEntryDto } from '@whitebank/core/shared';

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

const ATTEMPT_FAILED = 'Booking attempt failed';

/**
 * A booking that fails runs several attempts in a row, each stored as its own entry (AC-S3-14). The screen shows a run of
 * them as one row so the history reads as one failure, not three. The stored history is not changed.
 */
export function collapseAttempts(history: HistoryEntryDto[]): HistoryEntryDto[] {
  const out: HistoryEntryDto[] = [];
  for (const h of history) {
    const prev = out[out.length - 1];
    if (h.action === ATTEMPT_FAILED && prev?.action === ATTEMPT_FAILED && prev.actorName === h.actorName) {
      out[out.length - 1] = { ...prev, note: { ...prev.note, attemptTo: (h.note as { attempt?: unknown } | null)?.attempt ?? null } };
    } else out.push(h);
  }
  return out;
}

function attemptsSentence(n: Record<string, unknown>): string {
  const from = typeof n.attempt === 'number' ? n.attempt : null;
  const to = typeof n.attemptTo === 'number' ? n.attemptTo : null;
  const which = from === null ? '' : to !== null && to !== from ? ` (attempts ${from} to ${to})` : ` (attempt ${from})`;
  return `Approved the booking; the core did not confirm it${which}`;
}

/** A document action (S5a): the status does not move, so the sentence names the document and version only; no file name is ever in a note. */
function documentSentence(action: string, n: Record<string, unknown>): string | null {
  const label = DOCUMENT_TYPE_LABELS[n.documentType as DocumentType] ?? 'a document';
  const version = typeof n.version === 'number' ? `, version ${n.version}` : '';
  const why = str(n.reason);
  switch (action) {
    case 'document_uploaded':
      return `Uploaded ${label}${version}`;
    case 'document_upload_refused':
      return `Upload of ${label} refused: the simulated virus scan found a threat`;
    case 'document_upload_failed':
      return `Upload of ${label} not completed: the simulated virus scan could not be reached`;
    case 'document_verified':
      return `Verified ${label}${version}`;
    case 'document_rejected':
      return `Rejected ${label}${version}${why ? `: ${why}` : ''}`;
    default:
      return null;
  }
}

/** An income check (S5b): the status moves only when a mismatch refers an Auto-approved case. */
function incomeCheckSentence(h: HistoryEntryDto, n: Record<string, unknown>): string | null {
  const known = DOCUMENT_TYPE_LABELS[n.documentType as DocumentType];
  const doc = `${known ? `the ${known.toLowerCase()}` : 'a document'}${typeof n.version === 'number' ? `, version ${n.version}` : ''}`;
  switch (h.action) {
    case 'income_check_matched':
      return `The simulated OCR read ${doc}: it matches the declared income`;
    case 'income_check_mismatch':
      return `The simulated OCR read ${doc}: it does not match the declared income${h.toStatus === 'Referred' && h.fromStatus !== 'Referred' ? ', so the case was referred' : ''}`;
    case 'income_check_not_read':
      return `The simulated OCR read ${doc}: it could not be read`;
    case 'income_check_unavailable':
      return `The simulated OCR was unavailable for ${doc}`;
    default:
      return null;
  }
}

export function historyView(h: HistoryEntryDto, money: (v: string) => string): HistoryView {
  const n = h.note ?? {};
  const code = str(n.reasonCode);
  const rationale = str(n.rationale);
  const reason = code && rationale ? { code, rationale } : null;
  const system = h.actorType === 'system';
  const base = { actor: system ? 'System (simulated)' : h.actorName, reason: null, escalation: null, simulated: h.simulated && !system };
  switch (h.action) {
    case ATTEMPT_FAILED:
      return { ...base, sentence: attemptsSentence(n), reason: null };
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
    case 'Withdrawn':
    case 'Cancelled':
      return { ...base, sentence: `${h.action === 'Withdrawn' ? 'Withdrew' : 'Cancelled'} the case${str(n.reason) ? `: ${str(n.reason)}` : ''}` };
    case 'Offer expired':
      return { ...base, sentence: 'The offer expired without being accepted' };
    default:
      return { ...base, sentence: documentSentence(h.action, n) ?? incomeCheckSentence(h, n) ?? plain(h) };
  }
}
