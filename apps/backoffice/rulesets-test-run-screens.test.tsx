import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { DecisionChanges, RuleSetDetailDto, RuleSetTestRunDto, RuleSetVersionDto, TestRunResult, TestRunRow } from '@whitebank/core/shared';

vi.mock('next/navigation', async () => {
  const s = await import('./test-support');
  return { useRouter: () => s.router, usePathname: () => s.nav.pathname, useSearchParams: () => new URLSearchParams() };
});

import { RuleSetsScreen } from './components/rulesets-screen';
import { USERS, fail, mockApi, problem, renderAs } from './test-support';

beforeEach(() => vi.clearAllMocks());

const RINA = '1c000000-0000-4000-8000-000000000002';
const BASE = { 'GET /rulesets/approvers': [{ id: RINA, name: 'Rina Aquino' }], 'GET /rulesets/change-log': [] as unknown[] };
const version = (over: Partial<RuleSetVersionDto>): RuleSetVersionDto => ({
  effectiveFrom: null, inForce: false,
  id: 'r1', version: 'v1', status: 'published', basedOnVersion: null, draftedBy: null, draftedByName: null, approvedBy: null, approvedByName: null,
  publishedAt: null, rejectionReason: null, createdAt: '2026-11-29T00:00:00.000Z',
  bands: { approveMin: 700, referMin: 600, maxAutoAmount: '150000.00' }, authorityLimits: { [RINA]: '1000000.00' }, ...over,
});
const inReview = version({ id: 'r4', version: 'v4', status: 'in_review', draftedBy: 'someone-else', draftedByName: 'Celia Ortiz' });
const draft = version({ id: 'r3', version: 'v3', status: 'draft', draftedBy: USERS.credit_risk_manager.id, draftedByName: 'Celia Ortiz' });
const detail = (v: RuleSetVersionDto): RuleSetDetailDto => ({ ...v, diff: [], note: 'Changes apply to new applications only.' });

const res = (outcome: TestRunResult['outcome'], score: number, reasonCodes: string[] = []): TestRunResult => ({ outcome, score, band: null, reasonCodes });
const none: DecisionChanges = { outcome: null, score: null, band: null, reasonCodesAdded: [], reasonCodesRemoved: [] };
const row = (over: Partial<TestRunRow>): TestRunRow => ({
  applicationId: 'aaaaaaaa-0000-4000-8000-000000000001', applicantName: 'Ana Reyes', storedVersion: 'v1',
  stored: res('auto_approve', 720, ['AP_OK']), live: res('auto_approve', 720, ['AP_OK']), tested: res('refer', 650, ['RF_GREY_ZONE']), status: 'changed',
  changesVsStored: { ...none, outcome: { from: 'auto_approve', to: 'refer' }, score: { from: 720, to: 650 }, reasonCodesAdded: ['RF_GREY_ZONE'], reasonCodesRemoved: ['AP_OK'] },
  changesVsLive: { ...none, outcome: { from: 'auto_approve', to: 'refer' }, score: { from: 720, to: 650 }, reasonCodesAdded: ['RF_GREY_ZONE'], reasonCodesRemoved: ['AP_OK'] },
  reason: null, ...over,
});
const run = (summary: Partial<RuleSetTestRunDto['summary']>, rows: TestRunRow[]): RuleSetTestRunDto => ({
  ruleSetVersion: 'v4', inForceVersion: 'v2', simulated: true, rows,
  summary: {
    tested: 12, notRun: 0, unchanged: 10, changed: 2,
    vsStored: { unchanged: 11, changed: 1, outcomeChanges: [{ from: 'auto_approve', to: 'refer', count: 1 }] },
    vsLive: { unchanged: 10, changed: 2, outcomeChanges: [{ from: 'auto_approve', to: 'refer', count: 2 }] }, ...summary,
  },
});
const open = async (name: string) => userEvent.click(await screen.findByRole('button', { name: `Show details of ${name}` }));

describe('test-run panel', () => {
  it('AC-S9B-09 the checker sees the panel on an In review version next to approve and reject', async () => {
    mockApi({ ...BASE, 'GET /rulesets': [inReview], 'GET /rulesets/r4': detail(inReview) });
    renderAs('tenant_admin', <RuleSetsScreen />);
    await open('v4');
    const panel = await screen.findByRole('region', { name: 'Test of v4' });
    expect(within(panel).getByText('Simulated')).toBeInTheDocument();
    expect(within(panel).getByText(/Nothing is changed or sent to the bureau/)).toBeInTheDocument();
    expect(within(panel).getByRole('button', { name: 'Run test' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Approve and publish v4' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Reject v4' })).toBeInTheDocument();
  });

  it('AC-S9B-09 a run shows the simulated summary, the moves and the differing rows, changed before not run', async () => {
    const api = mockApi({
      ...BASE, 'GET /rulesets': [inReview], 'GET /rulesets/r4': detail(inReview),
      'POST /rulesets/r4/test-run': run({ changed: 1, notRun: 1, unchanged: 10 }, [
        row({ applicationId: 'n', applicantName: 'Not Run', status: 'not_run', reason: 'Stored inputs are incomplete', tested: null, live: null, changesVsStored: null, changesVsLive: null }),
        row({ applicationId: 'u', applicantName: 'Same Person', status: 'unchanged' }),
        row({ changesVsLive: none }),
      ]),
    });
    renderAs('tenant_admin', <RuleSetsScreen />);
    await open('v4');
    await userEvent.click(await screen.findByRole('button', { name: 'Run test' }));
    expect(await screen.findByRole('status')).toHaveTextContent('Tested 12 past applications (simulated): 1 changed, 10 unchanged, 1 not run.');
    expect(api.sent('POST /rulesets/r4/test-run')).toHaveLength(1);
    expect(api.sent('POST /rulesets/r4/test-run')[0].init?.body).toBeUndefined();
    expect(screen.getByText('2 applications')).toBeInTheDocument(); // the move, with its outcome badges
    expect(screen.getByText('against the live version v2')).toBeInTheDocument();
    expect(screen.getByText('against the stored decision')).toBeInTheDocument();
    expect(screen.getByText('Against the stored decision (v1): Auto-approved, score 720 to Referred, score 650. Reason codes added: RF_GREY_ZONE. Removed: AP_OK.')).toBeInTheDocument();
    expect(screen.getByText('Against the live version (v2): no difference.')).toBeInTheDocument();
    expect(screen.getByText('Stored inputs are incomplete')).toBeInTheDocument();
    expect(screen.queryByText('Same Person')).toBeNull();
    const names = screen.getAllByText(/Ana Reyes|Not Run/).map((e) => e.textContent);
    expect(names).toEqual(['Ana Reyes', 'Not Run']);
    expect(screen.getByText('Results are not saved.')).toBeInTheDocument(); // a version in review cannot be edited, so no run-again hint
    expect(screen.getByRole('button', { name: 'Run again' })).toBeInTheDocument();
  });

  it('AC-S9B-09 when nothing differs the panel says so with the tested count', async () => {
    mockApi({
      ...BASE, 'GET /rulesets': [inReview], 'GET /rulesets/r4': detail(inReview),
      'POST /rulesets/r4/test-run': run({ changed: 0, unchanged: 12, vsStored: { unchanged: 12, changed: 0, outcomeChanges: [] }, vsLive: { unchanged: 12, changed: 0, outcomeChanges: [] } }, []),
    });
    renderAs('tenant_admin', <RuleSetsScreen />);
    await open('v4');
    await userEvent.click(await screen.findByRole('button', { name: 'Run test' }));
    expect(await screen.findByRole('status')).toHaveTextContent(/^No differences\. All 12 past applications decide the same/);
  });

  it('AC-S9B-09 with no decided applications it says there is nothing to test against', async () => {
    mockApi({
      ...BASE, 'GET /rulesets': [inReview], 'GET /rulesets/r4': detail(inReview),
      'POST /rulesets/r4/test-run': run({ tested: 0, changed: 0, unchanged: 0, vsStored: { unchanged: 0, changed: 0, outcomeChanges: [] }, vsLive: { unchanged: 0, changed: 0, outcomeChanges: [] } }, []),
    });
    renderAs('tenant_admin', <RuleSetsScreen />);
    await open('v4');
    await userEvent.click(await screen.findByRole('button', { name: 'Run test' }));
    expect(await screen.findByRole('status')).toHaveTextContent('There are no decided applications to test against yet.');
  });

  it('AC-S9B-09 an API refusal shows its message and no result', async () => {
    mockApi({ ...BASE, 'GET /rulesets': [inReview], 'GET /rulesets/r4': detail(inReview), 'POST /rulesets/r4/test-run': fail(403, problem(403, 'Your role cannot run a test.')) });
    renderAs('tenant_admin', <RuleSetsScreen />);
    await open('v4');
    await userEvent.click(await screen.findByRole('button', { name: 'Run test' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Your role cannot run a test.');
    expect(screen.getByRole('status')).toBeEmptyDOMElement(); // the live region stays mounted but says nothing
    expect(screen.getByRole('button', { name: 'Run test' })).not.toHaveAttribute('aria-disabled');
  });

  it('AC-S9B-09 the result is dropped when the draft is saved', async () => {
    mockApi({
      ...BASE, 'GET /rulesets': [draft], 'GET /rulesets/r3': detail(draft), 'PUT /rulesets/r3': draft,
      'POST /rulesets/r3/test-run': { ...run({}, [row({})]), ruleSetVersion: 'v3' },
    });
    renderAs('credit_risk_manager', <RuleSetsScreen />);
    await open('v3');
    await userEvent.click(await screen.findByRole('button', { name: 'Run test' }));
    await screen.findByText(/Tested 12 past applications/);
    await userEvent.click(screen.getByRole('button', { name: 'Save draft' }));
    await waitFor(() => expect(screen.queryByText(/Tested 12 past applications/)).toBeNull());
    expect(screen.getByRole('button', { name: 'Run test' })).toBeInTheDocument();
  });
});
