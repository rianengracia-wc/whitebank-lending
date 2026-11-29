import type { DecisionChanges, DecisionOutcome, RuleSetStatus, RuleSetTestRunDto, TestRunResult, TestRunRow } from '@whitebank/core/shared';

/** What the test-run panel decides and says, as pure functions. The counts come from the API summary and are never recomputed. */

export const OUTCOME_WORDS: Record<DecisionOutcome, string> = { auto_approve: 'Auto-approved', refer: 'Referred', decline: 'Declined' };

export const TEST_RUN_NOTE = 'Results are not saved. Run again after you edit this draft.';

/** Only a Draft can still be edited, so only a Draft is told to run again after an edit. */
export const testRunNote = (status: RuleSetStatus): string => (status === 'draft' ? TEST_RUN_NOTE : 'Results are not saved.');
export const NO_DECIDED = 'There are no decided applications to test against yet.';
const NOT_RUN_FALLBACK = 'Could not be tested: the stored inputs are incomplete or cannot be evaluated.';

const apps = (n: number) => `${n} past application${n === 1 ? '' : 's'}`;

export const summarySentence = (d: RuleSetTestRunDto): string =>
  `Tested ${apps(d.summary.tested)} (simulated): ${d.summary.changed} changed, ${d.summary.unchanged} unchanged, ${d.summary.notRun} not run.`;

export interface MoveView {
  from: DecisionOutcome;
  to: DecisionOutcome;
  count: number;
  /** Null when the live version and the stored decisions agree, so the move is said once. */
  against: string | null;
}

/** The outcome moves from the counts the API returned: one list when both baselines agree, else against the live version, then the stored decisions. */
export function moveViews(d: RuleSetTestRunDto): MoveView[] {
  const { vsLive, vsStored } = d.summary;
  if (JSON.stringify(vsLive.outcomeChanges) === JSON.stringify(vsStored.outcomeChanges)) return vsLive.outcomeChanges.map((m) => ({ ...m, against: null }));
  const live = d.inForceVersion ? `the live version ${d.inForceVersion}` : 'the live version';
  return [...vsLive.outcomeChanges.map((m) => ({ ...m, against: live })), ...vsStored.outcomeChanges.map((m) => ({ ...m, against: 'the stored decision' }))];
}

export const moveLines = (d: RuleSetTestRunDto): string[] =>
  moveViews(d).map((m) => `${OUTCOME_WORDS[m.from]} to ${OUTCOME_WORDS[m.to]}: ${m.count}${m.against ? ` against ${m.against}` : ''}`);

/** Changed rows first, then not-run rows; unchanged rows are not listed. */
export function listedRows(rows: TestRunRow[]): TestRunRow[] {
  return [...rows.filter((r) => r.status === 'changed'), ...rows.filter((r) => r.status === 'not_run')];
}

/** The empty and no-decided states; null when there is something to list. */
export function emptyText(d: RuleSetTestRunDto): string | null {
  if (d.summary.tested === 0) return NO_DECIDED;
  if (d.summary.changed === 0 && d.summary.notRun === 0)
    return `No differences. All ${apps(d.summary.tested)} decide the same under this version, against both the stored decisions and the live version.`;
  return null;
}

const side = (r: TestRunResult) => `${OUTCOME_WORDS[r.outcome]}, score ${r.score ?? 'none'}`;

/** "Against the stored decision (v1): Auto-approved, score 720 to Referred, score 650. Reason codes added: X. Removed: Y." */
export function comparisonLine(against: string, base: TestRunResult | null, tested: TestRunResult | null, c: DecisionChanges | null): string {
  if (!base || !tested || !c) return `${against}: not compared.`;
  const parts: string[] = [];
  if (c.outcome && !c.score) parts.push(`${OUTCOME_WORDS[base.outcome]} to ${OUTCOME_WORDS[tested.outcome]} (score ${base.score ?? 'none'} unchanged).`);
  else if (c.outcome || c.score || c.band) parts.push(`${side(base)} to ${side(tested)}.`);
  if (c.reasonCodesAdded.length) parts.push(`Reason codes added: ${c.reasonCodesAdded.join(', ')}.`);
  if (c.reasonCodesRemoved.length) parts.push(`${c.reasonCodesAdded.length ? 'Removed' : 'Reason codes removed'}: ${c.reasonCodesRemoved.join(', ')}.`);
  return `${against}: ${parts.length ? parts.join(' ') : 'no difference.'}`;
}

export function rowLines(d: RuleSetTestRunDto, r: TestRunRow): { both: string } | { stored: string; live: string } | { notRun: string } {
  if (r.status === 'not_run') return { notRun: r.reason ?? NOT_RUN_FALLBACK };
  // Decided under the live version: the two baselines are the same decision, so say it once.
  if (d.inForceVersion !== null && r.storedVersion === d.inForceVersion)
    return { both: comparisonLine(`Against the stored decision and the live version (${r.storedVersion})`, r.stored, r.tested, r.changesVsStored) };
  return {
    stored: comparisonLine(`Against the stored decision (${r.storedVersion})`, r.stored, r.tested, r.changesVsStored),
    live: comparisonLine(`Against the live version${d.inForceVersion ? ` (${d.inForceVersion})` : ''}`, r.live, r.tested, r.changesVsLive),
  };
}

/** A result belongs to the version that was run; saving that draft makes it stale, so it is dropped. */
export const staleAfterSave = (result: Pick<RuleSetTestRunDto, 'ruleSetVersion'> | undefined, savedVersion: string): boolean =>
  result !== undefined && result.ruleSetVersion === savedVersion;
