import { compareDecision, hasChanges, summariseTestRun, testRunNote, type TestRunResult, type TestRunRow } from './rulesets';

const auto: TestRunResult = { outcome: 'auto_approve', score: 720, band: 'approve', reasonCodes: ['AP_OK'] };
const refer: TestRunResult = { outcome: 'refer', score: 720, band: 'refer', reasonCodes: ['RF_GREY_ZONE'] };
const knockout: TestRunResult = { outcome: 'decline', score: null, band: null, reasonCodes: ['KO_AGE'] };

describe('AC-S9B-02 compareDecision', () => {
  it('is empty for equal results and treats a knockout null score and band as equal', () => {
    expect(hasChanges(compareDecision(auto, { ...auto }))).toBe(false);
    expect(hasChanges(compareDecision(knockout, { ...knockout }))).toBe(false);
  });

  it('lists outcome, score, band and reason codes added and removed', () => {
    const c = compareDecision(auto, { ...refer, score: 650 });
    expect(c.outcome).toEqual({ from: 'auto_approve', to: 'refer' });
    expect(c.score).toEqual({ from: 720, to: 650 });
    expect(c.band).toEqual({ from: 'approve', to: 'refer' });
    expect(c.reasonCodesAdded).toEqual(['RF_GREY_ZONE']);
    expect(c.reasonCodesRemoved).toEqual(['AP_OK']);
  });

  it('compares reason codes as a set, ignoring order', () => {
    const c = compareDecision({ ...auto, reasonCodes: ['A', 'B'] }, { ...auto, reasonCodes: ['B', 'A'] });
    expect(hasChanges(c)).toBe(false);
  });

  it('shows a score appearing where a knockout had none', () => {
    expect(compareDecision(knockout, auto).score).toEqual({ from: null, to: 720 });
  });
});

const row = (over: Partial<TestRunRow>): TestRunRow => ({
  applicationId: 'a',
  applicantName: 'A',
  storedVersion: 'v2',
  stored: auto,
  live: auto,
  tested: auto,
  status: 'unchanged',
  changesVsStored: compareDecision(auto, auto),
  changesVsLive: compareDecision(auto, auto),
  reason: null,
  ...over,
});

describe('AC-S9B-02 summariseTestRun', () => {
  it('counts rows per status and per comparison, and each outcome change', () => {
    const moved = compareDecision(auto, refer);
    const rows: TestRunRow[] = [
      row({}),
      row({ applicationId: 'b', tested: refer, status: 'changed', changesVsStored: moved, changesVsLive: moved }),
      row({ applicationId: 'c', tested: refer, status: 'changed', changesVsStored: moved, changesVsLive: moved }),
      // pinned to an older version: differs from stored only
      row({ applicationId: 'd', stored: refer, live: auto, tested: auto, status: 'changed', changesVsStored: compareDecision(refer, auto), changesVsLive: compareDecision(auto, auto) }),
      row({ applicationId: 'e', live: null, tested: null, status: 'not_run', changesVsStored: null, changesVsLive: null, reason: 'x' }),
    ];
    const s = summariseTestRun(rows);
    expect(s).toMatchObject({ tested: 5, notRun: 1, unchanged: 1, changed: 3 });
    expect(s.vsLive).toEqual({ unchanged: 2, changed: 2, outcomeChanges: [{ from: 'auto_approve', to: 'refer', count: 2 }] });
    expect(s.vsStored.changed).toBe(3);
    expect(s.vsStored.outcomeChanges).toEqual([
      { from: 'auto_approve', to: 'refer', count: 2 },
      { from: 'refer', to: 'auto_approve', count: 1 },
    ]);
    expect(testRunNote(s)).toBe('tested 5, changed 3, not run 1');
  });
});
