import { describe, expect, it } from 'vitest';
import type { DecisionChanges, RuleSetTestRunDto, TestRunResult, TestRunRow } from '@whitebank/core/shared';
import { comparisonLine, emptyText, listedRows, moveLines, moveViews, rowLines, staleAfterSave, summarySentence, testRunNote } from './ruleset-test-model';

const res = (outcome: TestRunResult['outcome'], score: number, reasonCodes: string[] = []): TestRunResult => ({ outcome, score, band: null, reasonCodes });
const none: DecisionChanges = { outcome: null, score: null, band: null, reasonCodesAdded: [], reasonCodesRemoved: [] };
const row = (over: Partial<TestRunRow>): TestRunRow => ({
  applicationId: 'a1', applicantName: 'Ana', storedVersion: 'v1', stored: res('auto_approve', 720, ['AP_OK']), live: res('auto_approve', 720, ['AP_OK']), tested: res('refer', 650, ['RF_GREY_ZONE']),
  status: 'changed', changesVsStored: { ...none, outcome: { from: 'auto_approve', to: 'refer' }, score: { from: 720, to: 650 }, reasonCodesAdded: ['RF_GREY_ZONE'], reasonCodesRemoved: ['AP_OK'] }, changesVsLive: none, reason: null, ...over,
});
const dto = (over: Partial<RuleSetTestRunDto['summary']> = {}, rows: TestRunRow[] = []): RuleSetTestRunDto => ({
  ruleSetVersion: 'v3', inForceVersion: 'v2', simulated: true, rows,
  summary: {
    tested: 12, notRun: 0, unchanged: 10, changed: 2,
    vsStored: { unchanged: 11, changed: 1, outcomeChanges: [{ from: 'refer', to: 'auto_approve', count: 1 }] },
    vsLive: { unchanged: 10, changed: 2, outcomeChanges: [{ from: 'auto_approve', to: 'refer', count: 2 }] }, ...over,
  },
});

describe('ruleset test model', () => {
  it('AC-S9B-09 the summary sentence uses the API counts and says simulated', () => {
    expect(summarySentence(dto())).toBe('Tested 12 past applications (simulated): 2 changed, 10 unchanged, 0 not run.');
    expect(summarySentence(dto({ tested: 1, changed: 0, unchanged: 1 }))).toContain('Tested 1 past application (simulated)');
  });

  it('AC-S9B-09 outcome moves use the status wording, live first, then stored', () => {
    expect(moveLines(dto())).toEqual(['Auto-approved to Referred: 2 against the live version v2', 'Referred to Auto-approved: 1 against the stored decision']);
    expect(moveLines(dto({ vsLive: { unchanged: 12, changed: 0, outcomeChanges: [] }, vsStored: { unchanged: 12, changed: 0, outcomeChanges: [] } }))).toEqual([]);
  });

  it('AC-S9B-09 changed rows come first, then not run; unchanged rows are not listed', () => {
    const rows = [row({ applicationId: 'u', status: 'unchanged' }), row({ applicationId: 'n', status: 'not_run' }), row({ applicationId: 'c' })];
    expect(listedRows(rows).map((r) => r.applicationId)).toEqual(['c', 'n']);
  });

  it('AC-S9B-09 the row lines show the stored and live comparison with score and reason code changes', () => {
    const t = rowLines(dto(), row({}));
    expect(t).toEqual({
      stored: 'Against the stored decision (v1): Auto-approved, score 720 to Referred, score 650. Reason codes added: RF_GREY_ZONE. Removed: AP_OK.',
      live: 'Against the live version (v2): no difference.',
    });
    expect(comparisonLine('X', res('refer', 600), res('refer', 600, ['A']), { ...none, reasonCodesRemoved: ['B'] })).toBe('X: Reason codes removed: B.');
  });

  it('AC-S9B-09 a not-run row shows the API reason as given', () => {
    expect(rowLines(dto(), row({ status: 'not_run', reason: 'Inputs incomplete', tested: null, live: null }))).toEqual({ notRun: 'Inputs incomplete' });
  });

  it('AC-S9B-09 empty and no-decided states', () => {
    expect(emptyText(dto({ changed: 0, unchanged: 12 }))).toMatch(/^No differences\. All 12 past applications decide the same/);
    expect(emptyText(dto({ tested: 0, changed: 0, unchanged: 0 }))).toBe('There are no decided applications to test against yet.');
    expect(emptyText(dto({ changed: 0, notRun: 1, unchanged: 11 }))).toBeNull();
  });

  it('AC-S9B-09 a result is stale after saving the version it was run for', () => {
    expect(staleAfterSave(dto(), 'v3')).toBe(true);
    expect(staleAfterSave(dto(), 'v4')).toBe(false);
    expect(staleAfterSave(undefined, 'v3')).toBe(false);
  });
});

describe('AC-S9B-09 one statement when stored and live agree', () => {
  const agree = { vsLive: { unchanged: 11, changed: 1, outcomeChanges: [{ from: 'auto_approve' as const, to: 'refer' as const, count: 1 }] }, vsStored: { unchanged: 11, changed: 1, outcomeChanges: [{ from: 'auto_approve' as const, to: 'refer' as const, count: 1 }] } };

  it('lists a move once, without a baseline, when the live version and the stored decisions give the same counts', () => {
    expect(moveViews(dto(agree))).toEqual([{ from: 'auto_approve', to: 'refer', count: 1, against: null }]);
    expect(moveLines(dto(agree))).toEqual(['Auto-approved to Referred: 1']);
  });

  it('says a row once when it was decided under the live version', () => {
    const t = rowLines(dto(), row({ storedVersion: 'v2', stored: res('auto_approve', 742), tested: res('refer', 742, ['RF_GREY_ZONE']), changesVsStored: { ...none, outcome: { from: 'auto_approve', to: 'refer' }, reasonCodesAdded: ['RF_GREY_ZONE'] } }));
    expect(t).toEqual({ both: expect.stringMatching(/^Against the stored decision and the live version \(v2\): Auto-approved to Referred \(score 742 unchanged\)\./) });
  });

  it('prints a score once when only the outcome moved, and both scores when the score moved', () => {
    const base = { outcome: 'auto_approve' as const, score: 742, band: 'approve' as const, reasonCodes: [] };
    const moved = { outcome: 'refer' as const, score: 742, band: 'refer' as const, reasonCodes: ['RF_GREY_ZONE'] };
    const c = { outcome: { from: 'auto_approve' as const, to: 'refer' as const }, score: null, band: { from: 'approve' as const, to: 'refer' as const }, reasonCodesAdded: ['RF_GREY_ZONE'], reasonCodesRemoved: [] };
    expect(comparisonLine('Against X', base, moved, c)).toBe('Against X: Auto-approved to Referred (score 742 unchanged). Reason codes added: RF_GREY_ZONE.');
    expect(comparisonLine('Against X', base, { ...moved, score: 650 }, { ...c, score: { from: 742, to: 650 } })).toContain('score 742 to Referred, score 650');
  });

  it('only a Draft is told to run again after an edit', () => {
    expect(testRunNote('draft')).toBe('Results are not saved. Run again after you edit this draft.');
    for (const s of ['in_review', 'published', 'archived'] as const) expect(testRunNote(s)).toBe('Results are not saved.');
  });
});

