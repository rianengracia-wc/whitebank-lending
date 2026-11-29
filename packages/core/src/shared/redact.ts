import { GENERIC_DECLINE_TEXT } from './decision';
import type { DecisionDto, HistoryEntryDto } from './dto';
import type { Role } from './roles';

export interface RedactableCase {
  decision?: DecisionDto | null;
  history?: HistoryEntryDto[];
}

/**
 * What a role may see of a case escalated to Compliance. Compliance sees everything; every other role sees the
 * decision as a generic borrower-safe decline and the history without its notes, so no sanctions detail leaks (A24, D10).
 * Pure: the stored record and history are never changed (ADR-005 R2).
 */
export function redactForRole<T extends RedactableCase>(role: Role, escalated: boolean, view: T): T {
  if (!escalated || role === 'compliance') return view;
  const out: T = { ...view };
  if (view.decision) {
    const d = view.decision;
    const text = d.reasonCodes[0]?.borrowerText ?? GENERIC_DECLINE_TEXT;
    out.decision = {
      ...d,
      ruleResults: [],
      factorPoints: [],
      reasonCodes: [{ code: 'DECLINED', staffText: text, borrowerText: text }],
      inputs: { ...d.inputs, kycCleared: null },
    };
  }
  if (view.history) {
    out.history = view.history.map((h) => ({
      ...h,
      note: null,
      action: h.action === 'Escalated to Compliance' ? 'Reviewed' : h.action,
    }));
  }
  return out;
}
