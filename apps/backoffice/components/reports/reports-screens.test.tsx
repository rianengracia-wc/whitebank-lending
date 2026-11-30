import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { RESTRICTED_DECLINE_CODE } from '@whitebank/core/shared';
import type { CollectionsPerformanceDto, CollectionsPerformanceFigures, DecisionMixReportDto, FunnelReportDto, TurnaroundReportDto } from '@whitebank/core/shared';

vi.mock('next/navigation', async () => {
  const s = await import('../../test-support');
  return { useRouter: () => s.router, usePathname: () => s.nav.pathname, useSearchParams: () => new URLSearchParams() };
});

import { ReportsScreen } from './reports-screen';
import { fail, mockApi, problem, renderAs } from '../../test-support';

beforeEach(() => vi.clearAllMocks());

const counts = { submitted: 10, referred: 4, approved: 5, declined: 3, booked: 2 };
const funnel: FunnelReportDto = { from: null, to: null, rows: [{ productCode: 'PL', productName: 'Personal loan', ...counts }], totals: counts };
const turnaround: TurnaroundReportDto = {
  from: null, to: null, businessDaysOnly: true, calendarVersion: 1,
  stages: [
    {
      stage: 'referral', label: 'Referred to Recommended', count: 10, medianSeconds: 4800, maxSeconds: 90000,
      byUser: [{ userName: 'Lia Cruz', count: 6, medianSeconds: 45, maxSeconds: 120 }],
      sla: { targetSeconds: 86400, withinTarget: 8, ended: 10, openPastTarget: 2 },
    },
    { stage: 'decision', label: 'Recommended to decision', count: 0, medianSeconds: 0, maxSeconds: 0, byUser: [] },
  ],
};
const mix: DecisionMixReportDto = {
  from: null, to: null, outcomes: { autoApproved: 3, declined: 3, referred: 4 }, overridden: 1,
  reasonCodes: [
    { code: 'LOW_INCOME', staffText: 'Income below the minimum', count: 1 },
    { code: RESTRICTED_DECLINE_CODE, staffText: 'hidden', count: 2 },
  ],
};
const cf = (o: Partial<CollectionsPerformanceFigures> = {}): CollectionsPerformanceFigures => ({
  cases: 4, cured: 1, contacts: 4, reached: 3, promises: 3, kept: 1, broken: 1, open: 1,
  overdue: '32950.50', recovered: '11650.50', contactRate: '0.7500', promiseKeptRate: '0.5000', cureRate: '0.2500', recoveryRate: '0.3536', ...o,
});
const collections: CollectionsPerformanceDto = { simulated: true, from: null, to: null, lowVolume: false, rows: [{ bucket: '1-30', ...cf() }], totals: cf() };
const ok = { 'GET /reports/funnel': funnel, 'GET /reports/turnaround': turnaround, 'GET /reports/decision-mix': mix, 'GET /reports/collections-performance': collections };

describe('reports screen', () => {
  it('AC-RPT-01 AC-RPT-11 shows the funnel without a repeated Totals row for one product, one h1 and an h2 per report', async () => {
    mockApi(ok);
    renderAs('loan_ops_supervisor', <ReportsScreen />);
    const table = await screen.findByRole('table', { name: 'Applications by product and stage' });
    expect(within(table).getByRole('rowheader', { name: 'Personal loan' })).toBeInTheDocument();
    expect(within(table).queryByRole('rowheader', { name: 'Totals' })).toBeNull();
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual(['Origination funnel', 'Turnaround', 'Decision mix', 'Collections performance']);
  });

  it('AC-RPT-04 AC-RPT-05 shows turnaround durations, the SLA sentence and the by-user rows', async () => {
    mockApi(ok);
    renderAs('loan_ops_supervisor', <ReportsScreen />);
    const table = await screen.findByRole('table', { name: 'Time taken by stage' });
    expect(within(table).getAllByText('1 h 20 min').length).toBeGreaterThan(0);
    expect(within(table).getAllByText('None yet').length).toBeGreaterThan(0);
    expect(screen.getByText(/Needs attention: 8 of 10 referrals within 1 business day, 2 open past target/)).toBeInTheDocument();
    expect(screen.getByText(/the columns can add up to more than Submitted/)).toBeInTheDocument();
    expect(screen.getByText(/0 s means both happened in the same second/)).toBeInTheDocument();
    expect(screen.getByText(/Overridden: cases where an officer recommended/)).toBeInTheDocument();
    expect(screen.getByText('45 s')).toBeInTheDocument();
    expect(screen.getByText('Lia Cruz')).toBeInTheDocument();
  });

  it('AC-RPT-06 AC-RPT-07 AC-RPT-08 shows the decision figures and reasons, the restricted bucket by name', async () => {
    mockApi(ok);
    renderAs('loan_ops_supervisor', <ReportsScreen />);
    expect(await screen.findByText('Overridden')).toBeInTheDocument();
    const items = screen.getAllByRole('listitem').map((li) => li.textContent);
    expect(items.filter((t) => /Declined \(restricted\)|Income below/.test(t ?? ''))).toEqual(['Declined (restricted)2', 'Income below the minimum1']);
    expect(screen.queryByText('hidden')).not.toBeInTheDocument();
  });

  it('AC-HOL-16 the turnaround says it is business time, names the calendar version and shows Simulated calendar', async () => {
    mockApi(ok);
    renderAs('loan_ops_supervisor', <ReportsScreen />);
    expect(await screen.findByText(/Business time: weekends and holidays are not counted \(calendar v1\)\. Simulated calendar\./)).toBeInTheDocument();
  });

  it('AC-RPT-03 says so when the period is empty', async () => {
    const zero = { submitted: 0, referred: 0, approved: 0, declined: 0, booked: 0 };
    mockApi({
      'GET /reports/funnel': { from: null, to: null, rows: [], totals: zero },
      'GET /reports/turnaround': { from: null, to: null, businessDaysOnly: true, calendarVersion: 1, stages: [] },
      'GET /reports/decision-mix': { from: null, to: null, outcomes: { autoApproved: 0, declined: 0, referred: 0 }, overridden: 0, reasonCodes: [] },
      'GET /reports/collections-performance': { ...collections, rows: [], totals: cf({ cases: 0 }) },
    });
    renderAs('loan_ops_supervisor', <ReportsScreen />);
    expect(await screen.findAllByText('No applications in this period.')).toHaveLength(3);
  });

  it('AC-RPT-11 one failing report shows a readable error with Try again and keeps the others', async () => {
    mockApi({ ...ok, 'GET /reports/turnaround': fail(500, problem(500, 'Turnaround unavailable')) });
    renderAs('loan_ops_supervisor', <ReportsScreen />);
    expect(await screen.findByText('Turnaround unavailable')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /try again/i })).toBeInTheDocument();
    expect(await screen.findByRole('table', { name: 'Applications by product and stage' })).toBeInTheDocument();
  });

  it('AC-RPT-11 a range with To before From shows a message and sends no call; a good range is sent', async () => {
    const api = mockApi(ok);
    const user = userEvent.setup();
    renderAs('loan_ops_supervisor', <ReportsScreen />);
    await screen.findByRole('table', { name: 'Applications by product and stage' });
    expect(screen.getByRole('status')).toHaveTextContent('Showing all time');
    expect(screen.getByRole('button', { name: 'All time' })).toHaveAttribute('aria-pressed', 'true');
    await user.type(screen.getByLabelText('From'), '2026-11-30');
    await user.type(screen.getByLabelText('To'), '2026-11-01');
    await user.click(screen.getByRole('button', { name: 'Show' }));
    expect(screen.getByRole('alert')).toHaveTextContent('To is before From');
    expect(screen.getByLabelText('To')).toHaveAccessibleDescription(/To is before From/);
    expect(screen.getByLabelText('To')).toHaveFocus();
    expect(api.calls.some((c) => c.key.includes('from='))).toBe(false);

    await user.clear(screen.getByLabelText('From'));
    await user.type(screen.getByLabelText('From'), '2026-11-01');
    await user.clear(screen.getByLabelText('To'));
    await user.type(screen.getByLabelText('To'), '2026-11-30');
    await user.click(screen.getByRole('button', { name: 'Show' }));
    await vi.waitFor(() => expect(api.calls.map((c) => c.key)).toContain('GET /reports/funnel?from=2026-11-01&to=2026-11-30'));
    expect(screen.getByRole('status')).toHaveTextContent('Showing 2026-11-01 to 2026-11-30');
    expect(screen.getByRole('button', { name: 'All time' })).toHaveAttribute('aria-pressed', 'false');
  });

  it('AC-RPT-01 a quick period fills both dates and loads the reports', async () => {
    const api = mockApi(ok);
    const user = userEvent.setup();
    renderAs('loan_ops_supervisor', <ReportsScreen />);
    await screen.findByRole('table', { name: 'Applications by product and stage' });
    await user.click(screen.getByRole('button', { name: 'This month' }));
    await vi.waitFor(() => expect(api.calls.some((c) => /^GET \/reports\/funnel\?from=\d{4}-\d{2}-01&to=\d{4}-\d{2}-\d{2}$/.test(c.key))).toBe(true));
    expect((screen.getByLabelText('From') as HTMLInputElement).value).toMatch(/-01$/);
    expect(screen.getByRole('status')).toHaveTextContent(/^Showing \d{4}-\d{2}-01 to /);
  });

  it('AC-RPT5-12 shows the Collections performance section: Simulated tag, four figures, bucket table with totals, footnote', async () => {
    mockApi(ok);
    renderAs('loan_ops_supervisor', <ReportsScreen />);
    const table = await screen.findByRole('table', { name: 'Collections by bucket' });
    expect(within(table).getByRole('rowheader', { name: '1-30' })).toBeInTheDocument();
    expect(within(table).getByRole('rowheader', { name: 'Totals' })).toBeInTheDocument();
    const section = table.closest('section') as HTMLElement;
    expect(within(section).getByText('Simulated')).toBeInTheDocument();
    expect(within(section).getByText('3 of 4 contacts reached the borrower')).toBeInTheDocument();
    expect(within(section).getByText('1 kept, 1 broken, 1 open')).toBeInTheDocument();
    expect(within(section).getByText('1 of 4 cases cured')).toBeInTheDocument();
    expect(within(section).getByText('PHP 11,650.50 of PHP 32,950.50 overdue cleared')).toBeInTheDocument();
    expect(within(section).getByText('75%')).toBeInTheDocument();
    expect(within(section).getByText(/recovery is the overdue amount that cleared, not cash received/)).toBeInTheDocument();
    expect(within(section).queryByText(/indicative only/)).toBeNull();
    expect(within(section).getByText('Overdue cleared')).toBeInTheDocument();
  });

  it('AC-RPT5-12 no text in the Collections performance section is set at 60 or 70 percent ink (contrast under 4.5:1)', async () => {
    mockApi({ ...ok, 'GET /reports/collections-performance': { ...collections, lowVolume: true, totals: cf({ cases: 4, contacts: 0, reached: 0, contactRate: null }) } });
    renderAs('loan_ops_supervisor', <ReportsScreen />);
    const table = await screen.findByRole('table', { name: 'Collections by bucket' });
    const section = table.closest('section') as HTMLElement;
    expect(section.querySelectorAll('[class*="text-foreground/60"], [class*="text-foreground/70"]')).toHaveLength(0);
    expect(within(section).getByText(/indicative only/).className).toMatch(/bg-info-soft/);
  });

  it('AC-RPT5-12 shows the low-volume note and No data yet for a null rate', async () => {
    mockApi({ ...ok, 'GET /reports/collections-performance': { ...collections, lowVolume: true, totals: cf({ cases: 4, contacts: 0, reached: 0, contactRate: null }) } });
    renderAs('loan_ops_supervisor', <ReportsScreen />);
    expect(await screen.findByText('Based on 4 cases: rates are indicative only.')).toBeInTheDocument();
    expect(screen.getByText('No data yet')).toBeInTheDocument();
    expect(screen.getByText('0 of 0 contacts reached the borrower')).toBeInTheDocument();
  });

  it('AC-RPT5-12 AC-RPT-11 says so when there is no collection case in the range, with no table', async () => {
    mockApi({ ...ok, 'GET /reports/collections-performance': { ...collections, rows: [], totals: cf({ cases: 0 }) } });
    renderAs('loan_ops_supervisor', <ReportsScreen />);
    expect(await screen.findByText('No data for this range.')).toBeInTheDocument();
    expect(screen.queryByRole('table', { name: 'Collections by bucket' })).toBeNull();
  });

  it('AC-RPT5-12 AC-RPT-11 an error on the collections route shows a message with Try again and keeps the other three', async () => {
    mockApi({ ...ok, 'GET /reports/collections-performance': fail(500, problem(500, 'Collections unavailable')) });
    renderAs('loan_ops_supervisor', <ReportsScreen />);
    expect(await screen.findByText('Collections unavailable')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /try again/i })).toHaveLength(1);
    expect(await screen.findByRole('table', { name: 'Applications by product and stage' })).toBeInTheDocument();
    expect(screen.getByRole('table', { name: 'Time taken by stage' })).toBeInTheDocument();
    expect(screen.getByText('Overridden')).toBeInTheDocument();
  });
});
