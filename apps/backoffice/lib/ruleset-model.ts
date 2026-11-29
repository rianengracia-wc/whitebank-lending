import { RULESET_STATUS_LABELS, validateDraftChanges, type DiffRow, type RuleSetStatus, type RuleSetVersionDto } from '@whitebank/core/shared';

/** What the rule-set screen decides and says, as pure functions: tested without rendering. Hiding actions is cosmetic; the API enforces them (ADR-003 R4). */

export const statusLabel = (status: RuleSetStatus): string => RULESET_STATUS_LABELS[status];

export interface VersionActions {
  edit: boolean;
  submit: boolean;
  approve: boolean;
  reject: boolean;
  rollback: boolean;
}

/** Which buttons fit a version and the signed-in user: the maker edits and submits, a different user publishes or rejects. */
export function actionsFor(version: Pick<RuleSetVersionDto, 'status' | 'draftedBy'>, userId: string): VersionActions {
  const maker = version.draftedBy === userId;
  return {
    edit: version.status === 'draft' && maker,
    submit: version.status === 'draft' && maker,
    approve: version.status === 'in_review' && !maker,
    reject: version.status === 'in_review' && !maker,
    rollback: version.status === 'archived',
  };
}

/** One line under a version: who drafted it and, once published, who approved it. */
export function versionByline(v: Pick<RuleSetVersionDto, 'status' | 'draftedByName' | 'approvedByName' | 'basedOnVersion'>): string {
  const drafted = v.draftedByName ? `Drafted by ${v.draftedByName}` : 'Seeded';
  const based = v.basedOnVersion ? ` from ${v.basedOnVersion}` : '';
  const approved = v.status === 'published' || v.status === 'archived' ? (v.approvedByName ? `, approved by ${v.approvedByName}` : '') : '';
  return `${drafted}${based}${approved}`;
}

export interface DiffView {
  label: string;
  kind: 'score' | 'money';
  from: string | null;
  to: string | null;
}

const BAND_LABELS: Record<string, [string, DiffView['kind']]> = {
  approveMin: ['Approve from score', 'score'],
  referMin: ['Refer from score', 'score'],
  maxAutoAmount: ['Largest automatic approval', 'money'],
};

/** A diff row in words. An approver limit is named by the start of her id: the API sends no names for limits. */
export function diffView(row: DiffRow): DiffView {
  const [group, key] = row.field.split('.');
  if (group === 'bands') {
    const [label, kind] = BAND_LABELS[key] ?? [row.field, 'score' as const];
    return { label, kind, from: row.from, to: row.to };
  }
  return { label: `Approver limit (${key.slice(0, 8)})`, kind: 'money', from: row.from, to: row.to };
}

export interface RuleSetForm {
  approveMin: string;
  referMin: string;
  maxAutoAmount: string;
  /** Approver id to amount, for the approvers already in the rule set. */
  limits: Record<string, string>;
}

export function formFromVersion(v: Pick<RuleSetVersionDto, 'bands' | 'authorityLimits'>): RuleSetForm {
  return { approveMin: String(v.bands.approveMin), referMin: String(v.bands.referMin), maxAutoAmount: v.bands.maxAutoAmount, limits: { ...v.authorityLimits } };
}

const score = (s: string): number => (s.trim() === '' ? Number.NaN : Number(s));

export function formToBody(f: RuleSetForm) {
  return {
    bands: { approveMin: score(f.approveMin), referMin: score(f.referMin), maxAutoAmount: f.maxAutoAmount.trim() },
    authorityLimits: Object.fromEntries(Object.entries(f.limits).map(([id, amount]) => [id, amount.trim()])),
  };
}

/** The same checks the API makes, so a mistake shows before the request: field to message. Empty when the form is valid. */
export function checkForm(f: RuleSetForm, v: Pick<RuleSetVersionDto, 'bands' | 'authorityLimits'>): Record<string, string> {
  const checked = validateDraftChanges(formToBody(f), v, new Set(Object.keys(v.authorityLimits)));
  if (checked.ok) return {};
  const out: Record<string, string> = {};
  for (const e of checked.errors) out[e.field] ??= e.message;
  return out;
}

export function rejectHint(reason: string): string | null {
  const n = reason.trim().length;
  if (n === 0) return 'Give a reason; it is shown to the maker.';
  return n > 500 ? 'The reason is at most 500 characters.' : null;
}

export const CONFIRMATIONS = {
  submit: { title: 'Submit for review?', description: 'It can no longer be edited. A second user then approves or rejects it.', confirmLabel: 'Submit' },
  approve: { title: 'Approve and publish?', description: 'It becomes the Published version for new applications. The current one is archived. Applications already in flight keep their version.', confirmLabel: 'Publish' },
  reject: { title: 'Reject this version?', description: 'It goes back to Draft with your reason.', confirmLabel: 'Reject' },
  rollback: { title: 'Start a rollback?', description: 'This creates a new Draft with the values of this version. It needs the same review before it is published.', confirmLabel: 'Create draft' },
} as const;
