import type { FieldError } from './problem';
import { compareMoney, isMoneyString, normalizeMoney } from './money';
import type { RuleSetConfig } from './ruleset';
import type { DecisionBand, DecisionOutcome, DecisionResult } from './decision';

/** Rule-set versions and their review states (LND-DEC-003, LND-PC-005). */
export const RULESET_STATUSES = ['draft', 'in_review', 'published', 'archived'] as const;
export type RuleSetStatus = (typeof RULESET_STATUSES)[number];

export const RULESET_STATUS_LABELS: Record<RuleSetStatus, string> = {
  draft: 'Draft',
  in_review: 'In review',
  published: 'Published',
  archived: 'Archived',
};

/** The only parts of a rule set a draft may change (A-S9a-2). */
export interface EditableRuleSet {
  bands: RuleSetConfig['bands'];
  authorityLimits: Record<string, string>;
}

export interface DiffRow {
  field: string;
  from: string | null;
  to: string | null;
}

/** What a valid draft body gives back: the two groups, and the effective date when the body carried one (null clears it). */
export type ValidDraft = EditableRuleSet & { effectiveFrom?: string | null };

export interface ApproverDto {
  id: string;
  name: string;
}

export interface RuleSetVersionDto extends EditableRuleSet {
  id: string;
  version: string;
  /** Derived: a Published version that a newer one has replaced reads as archived. */
  status: RuleSetStatus;
  /** The requested date on a Draft or In review version (null: when approved), the actual date once Published. */
  effectiveFrom: string | null;
  /** True for the one Published version that decides new applications now. A Published version with a date ahead is scheduled, not in force. */
  inForce: boolean;
  basedOnVersion: string | null;
  draftedBy: string | null;
  draftedByName: string | null;
  approvedBy: string | null;
  approvedByName: string | null;
  publishedAt: string | null;
  rejectionReason: string | null;
  createdAt: string;
}

export interface RuleSetDetailDto extends RuleSetVersionDto {
  /** Against the Published version; empty for the Published version itself. */
  diff: DiffRow[];
  note: string;
}

export const RULESET_CHANGE_ACTIONS = ['draft', 'edit', 'submit', 'reject', 'publish', 'rollback', 'test_run'] as const;
export type RuleSetChangeAction = (typeof RULESET_CHANGE_ACTIONS)[number];

export interface RuleSetChangeLogDto {
  id: string;
  version: string;
  action: RuleSetChangeAction;
  actorId: string;
  actorName: string;
  at: string;
  note: string | null;
}

export const RULESET_NEW_APPLICATIONS_NOTE = 'Changes apply to new applications only; applications already in flight keep the version they started on.';

const ISO_DATE_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/;
const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const SCORE = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= 1000;

/**
 * Checks a draft body and returns the two editable groups to store: the body's groups where given, otherwise the base's.
 * An `effectiveFrom` (an ISO date-time in the future, or null) is passed through when the body has one. Anything other
 * than `bands`, `authorityLimits` and `effectiveFrom` is rejected. Pure; money is compared as strings, never as floats.
 */
export function validateDraftChanges(
  body: unknown,
  base: EditableRuleSet,
  approverIds: ReadonlySet<string>,
  now: Date = new Date(),
): { ok: true; value: ValidDraft } | { ok: false; errors: FieldError[] } {
  const errors: FieldError[] = [];
  if (!isObject(body)) return { ok: false, errors: [{ field: 'body', message: 'must be an object with bands and/or authorityLimits' }] };
  for (const key of Object.keys(body)) {
    if (key !== 'bands' && key !== 'authorityLimits' && key !== 'effectiveFrom') {
      errors.push({ field: key, message: 'cannot be changed in a draft; only bands, authorityLimits and effectiveFrom can' });
    }
  }
  let effectiveFrom: string | null | undefined;
  if ('effectiveFrom' in body && body.effectiveFrom !== undefined) {
    const e = body.effectiveFrom;
    if (e === null) effectiveFrom = null;
    else if (typeof e !== 'string' || !ISO_DATE_TIME.test(e) || Number.isNaN(Date.parse(e))) {
      errors.push({ field: 'effectiveFrom', message: 'must be a date and time such as 2026-12-05T09:00:00Z, or null' });
    } else if (Date.parse(e) <= now.getTime()) {
      errors.push({ field: 'effectiveFrom', message: 'must be in the future' });
    } else effectiveFrom = new Date(e).toISOString();
  }
  let bands = base.bands;
  let authorityLimits = base.authorityLimits;

  if (body.bands !== undefined) {
    const b = body.bands;
    if (!isObject(b)) errors.push({ field: 'bands', message: 'must be an object' });
    else {
      for (const key of Object.keys(b)) {
        if (!['approveMin', 'referMin', 'maxAutoAmount'].includes(key)) errors.push({ field: `bands.${key}`, message: 'is not a band field' });
      }
      if (!SCORE(b.approveMin)) errors.push({ field: 'bands.approveMin', message: 'must be a whole score from 0 to 1000' });
      if (!SCORE(b.referMin)) errors.push({ field: 'bands.referMin', message: 'must be a whole score from 0 to 1000' });
      if (!isMoneyString(b.maxAutoAmount)) errors.push({ field: 'bands.maxAutoAmount', message: 'must be a decimal string with at most two decimals, for example "150000.00"' });
      if (SCORE(b.approveMin) && SCORE(b.referMin) && b.approveMin < b.referMin) {
        errors.push({ field: 'bands.approveMin', message: 'must not be below the refer minimum' });
      }
      if (!errors.some((e) => e.field.startsWith('bands'))) {
        bands = { approveMin: b.approveMin as number, referMin: b.referMin as number, maxAutoAmount: normalizeMoney(b.maxAutoAmount as string) };
      }
    }
  }

  if (body.authorityLimits !== undefined) {
    const l = body.authorityLimits;
    if (!isObject(l)) errors.push({ field: 'authorityLimits', message: 'must be an object of approver id to amount' });
    else {
      const next: Record<string, string> = {};
      // An empty set would leave every new application without an approver who may approve it.
      if (Object.keys(l).length === 0) errors.push({ field: 'authorityLimits', message: 'needs at least one approver limit' });
      for (const [id, amount] of Object.entries(l)) {
        if (!approverIds.has(id)) errors.push({ field: `authorityLimits.${id}`, message: 'is not an approver' });
        else if (!isMoneyString(amount) || compareMoney(amount, '0.01') < 0) errors.push({ field: `authorityLimits.${id}`, message: 'must be a positive decimal string with at most two decimals' });
        else next[id] = normalizeMoney(amount);
      }
      if (!errors.some((e) => e.field.startsWith('authorityLimits'))) authorityLimits = next;
    }
  }

  return errors.length ? { ok: false, errors } : { ok: true, value: { bands, authorityLimits, ...(effectiveFrom !== undefined ? { effectiveFrom } : {}) } };
}

/** What a draft changes against the Published version: one row per changed band or limit, with old and new values. */
export function diffRuleSets(published: EditableRuleSet, draft: EditableRuleSet): DiffRow[] {
  const rows: DiffRow[] = [];
  const same = (a: string | number | null, b: string | number | null) => a === b;
  for (const key of ['approveMin', 'referMin', 'maxAutoAmount'] as const) {
    const from = String(published.bands[key]);
    const to = String(draft.bands[key]);
    if (!same(from, to)) rows.push({ field: `bands.${key}`, from, to });
  }
  for (const id of new Set([...Object.keys(published.authorityLimits), ...Object.keys(draft.authorityLimits)])) {
    const from = published.authorityLimits[id] ?? null;
    const to = draft.authorityLimits[id] ?? null;
    if (!same(from, to)) rows.push({ field: `authorityLimits.${id}`, from, to });
  }
  return rows;
}

/** The decision harness (LND-DEC-004, S9b): a rule-set version re-decides stored inputs and is compared with stored and live decisions. */
export const TEST_RUN_NOT_RUN_REASON = 'The stored inputs are incomplete or cannot be evaluated.';

/** What one decision gave, reduced to what the comparison looks at. Reason codes are sorted codes. */
export interface TestRunResult {
  outcome: DecisionOutcome;
  score: number | null;
  band: DecisionBand | null;
  reasonCodes: string[];
}

export interface FromTo<T> {
  from: T;
  to: T;
}

/** What differs between a base decision and the tested one; a field is null when it does not differ. */
export interface DecisionChanges {
  outcome: FromTo<DecisionOutcome> | null;
  score: FromTo<number | null> | null;
  band: FromTo<DecisionBand | null> | null;
  reasonCodesAdded: string[];
  reasonCodesRemoved: string[];
}

export type TestRunRowStatus = 'unchanged' | 'changed' | 'not_run';

export interface TestRunRow {
  applicationId: string;
  applicantName: string;
  /** The version the application was pinned to and decided with. */
  storedVersion: string;
  stored: TestRunResult;
  /** The live version (Published, in force) run over the same stored inputs; null when not run. */
  live: TestRunResult | null;
  /** The tested version run over the same stored inputs; null when not run. */
  tested: TestRunResult | null;
  /** unchanged: no difference against either; changed: a difference against the stored decision or the live version. */
  status: TestRunRowStatus;
  changesVsStored: DecisionChanges | null;
  changesVsLive: DecisionChanges | null;
  /** Set only when status is not_run. */
  reason: string | null;
}

export interface OutcomeChangeCount {
  from: DecisionOutcome;
  to: DecisionOutcome;
  count: number;
}

export interface ComparisonSummary {
  unchanged: number;
  changed: number;
  outcomeChanges: OutcomeChangeCount[];
}

export interface TestRunSummary {
  /** Every decided application considered; notRun of them could not be run. */
  tested: number;
  notRun: number;
  /** Row counts by status: changed is a difference against the stored decision or the live version. */
  unchanged: number;
  changed: number;
  vsStored: ComparisonSummary;
  vsLive: ComparisonSummary;
}

export interface RuleSetTestRunDto {
  /** The version that was run. */
  ruleSetVersion: string;
  /** The live version it was compared with; null only when none is in force. */
  inForceVersion: string | null;
  /** The past applications and their inputs are simulated data. */
  simulated: true;
  summary: TestRunSummary;
  rows: TestRunRow[];
}

export const toTestRunResult = (r: DecisionResult): TestRunResult => ({
  outcome: r.outcome,
  score: r.score,
  band: r.band,
  reasonCodes: r.reasonCodes.map((c) => c.code).sort(),
});

/** Compares the outcome, score, band and set of reason codes; pure, no rounding. */
export function compareDecision(base: TestRunResult, tested: TestRunResult): DecisionChanges {
  const b = new Set(base.reasonCodes);
  const t = new Set(tested.reasonCodes);
  return {
    outcome: base.outcome === tested.outcome ? null : { from: base.outcome, to: tested.outcome },
    score: base.score === tested.score ? null : { from: base.score, to: tested.score },
    band: base.band === tested.band ? null : { from: base.band, to: tested.band },
    reasonCodesAdded: [...t].filter((c) => !b.has(c)).sort(),
    reasonCodesRemoved: [...b].filter((c) => !t.has(c)).sort(),
  };
}

export const hasChanges = (c: DecisionChanges | null): boolean =>
  c !== null && (c.outcome !== null || c.score !== null || c.band !== null || c.reasonCodesAdded.length > 0 || c.reasonCodesRemoved.length > 0);

function summariseComparison(changes: (DecisionChanges | null)[]): ComparisonSummary {
  const counts = new Map<string, OutcomeChangeCount>();
  let changed = 0;
  for (const c of changes) {
    if (c === null) continue;
    if (hasChanges(c)) changed += 1;
    if (c.outcome) {
      const key = `${c.outcome.from}>${c.outcome.to}`;
      const entry = counts.get(key) ?? { from: c.outcome.from, to: c.outcome.to, count: 0 };
      entry.count += 1;
      counts.set(key, entry);
    }
  }
  const run = changes.filter((c) => c !== null).length;
  return { unchanged: run - changed, changed, outcomeChanges: [...counts.values()].sort((a, b) => `${a.from}>${a.to}`.localeCompare(`${b.from}>${b.to}`)) };
}

export function summariseTestRun(rows: TestRunRow[]): TestRunSummary {
  const notRun = rows.filter((r) => r.status === 'not_run').length;
  return {
    tested: rows.length,
    notRun,
    // row counts: changed is a difference against either baseline, so it can exceed each of vsStored.changed and vsLive.changed
    unchanged: rows.filter((r) => r.status === 'unchanged').length,
    changed: rows.filter((r) => r.status === 'changed').length,
    vsStored: summariseComparison(rows.map((r) => r.changesVsStored)),
    vsLive: summariseComparison(rows.map((r) => r.changesVsLive)),
  };
}

/** The change-log note of a run, for example `tested 12, changed 2, not run 0`. */
export const testRunNote = (s: TestRunSummary): string => `tested ${s.tested}, changed ${s.changed}, not run ${s.notRun}`;
