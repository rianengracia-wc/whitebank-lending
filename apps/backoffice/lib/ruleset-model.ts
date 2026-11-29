import { RULESET_STATUS_LABELS, validateDraftChanges, type ApproverDto, type DiffRow, type RuleSetChangeLogDto, type RuleSetStatus, type RuleSetVersionDto } from '@whitebank/core/shared';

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

type Dated = Pick<RuleSetVersionDto, 'status' | 'effectiveFrom' | 'inForce'>;

/** When a version takes effect, in words: in force, scheduled, replaced, or still to be set (`when` formats an instant in the tenant's time zone). */
export function effectiveNote(v: Dated, when: (iso: string) => string): string {
  if (v.status === 'draft' || v.status === 'in_review') return v.effectiveFrom ? `Asks to take effect ${when(v.effectiveFrom)}` : 'Takes effect when it is approved';
  if (v.status === 'published') return v.inForce ? `In force since ${when(v.effectiveFrom as string)}` : `Scheduled: takes effect ${when(v.effectiveFrom as string)}`;
  return v.effectiveFrom ? `Was in force from ${when(v.effectiveFrom)}` : 'Replaced by a newer version';
}

const pad = (n: number) => String(n).padStart(2, '0');

/** An instant as the value of a date-time field, in the browser's own time zone. */
export function toLocalInput(iso: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** A date-time field value as an instant; an empty field is null, and text that is not a date is passed on so the check flags it. */
export function fromLocalInput(value: string): string | null {
  if (value.trim() === '') return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? value : d.toISOString();
}

/** An approver by name, from the approvers read; an id never reaches the screen. */
export function approverName(id: string, approvers: readonly ApproverDto[] | undefined): string {
  return approvers?.find((a) => a.id === id)?.name ?? 'Approver';
}

/** The approvers a draft has no limit for yet, which the maker can add by name. */
export function addableApprovers(limits: Record<string, string>, approvers: readonly ApproverDto[] | undefined): ApproverDto[] {
  return (approvers ?? []).filter((a) => !(a.id in limits));
}

const LOG_VERBS: Record<RuleSetChangeLogDto['action'], string> = {
  draft: 'drafted',
  edit: 'edited',
  submit: 'submitted',
  reject: 'rejected',
  publish: 'approved',
  rollback: 'started a rollback as',
  test_run: 'ran a test of',
};

export function changeLogLine(e: Pick<RuleSetChangeLogDto, 'actorName' | 'action' | 'version'>): string {
  return `${e.actorName} ${LOG_VERBS[e.action]} ${e.version}`;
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

/** A diff row in words, with an approver limit named by the approver. */
export function diffView(row: DiffRow, approvers?: readonly ApproverDto[]): DiffView {
  const [group, key] = row.field.split('.');
  if (group === 'bands') {
    const [label, kind] = BAND_LABELS[key] ?? [row.field, 'score' as const];
    return { label, kind, from: row.from, to: row.to };
  }
  return { label: `Approver limit: ${approverName(key, approvers)}`, kind: 'money', from: row.from, to: row.to };
}

export interface RuleSetForm {
  approveMin: string;
  referMin: string;
  maxAutoAmount: string;
  /** Approver id to amount. */
  limits: Record<string, string>;
  /** The value of the date-time field: empty means "when approved". */
  effectiveFrom: string;
}

export function formFromVersion(v: Pick<RuleSetVersionDto, 'bands' | 'authorityLimits'> & Partial<Pick<RuleSetVersionDto, 'effectiveFrom'>>): RuleSetForm {
  return {
    approveMin: String(v.bands.approveMin),
    referMin: String(v.bands.referMin),
    maxAutoAmount: v.bands.maxAutoAmount,
    limits: { ...v.authorityLimits },
    effectiveFrom: toLocalInput(v.effectiveFrom ?? null),
  };
}

const score = (s: string): number => (s.trim() === '' ? Number.NaN : Number(s));

export function formToBody(f: RuleSetForm) {
  return {
    bands: { approveMin: score(f.approveMin), referMin: score(f.referMin), maxAutoAmount: f.maxAutoAmount.trim() },
    authorityLimits: Object.fromEntries(Object.entries(f.limits).map(([id, amount]) => [id, amount.trim()])),
    effectiveFrom: fromLocalInput(f.effectiveFrom),
  };
}

/** The same checks the API makes, so a mistake shows before the request: field to message. Empty when the form is valid. */
export function checkForm(
  f: RuleSetForm,
  v: Pick<RuleSetVersionDto, 'bands' | 'authorityLimits'>,
  approvers?: readonly ApproverDto[],
  now: Date = new Date(),
): Record<string, string> {
  const known = new Set([...Object.keys(v.authorityLimits), ...(approvers ?? []).map((a) => a.id)]);
  const checked = validateDraftChanges(formToBody(f), v, known, now);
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
