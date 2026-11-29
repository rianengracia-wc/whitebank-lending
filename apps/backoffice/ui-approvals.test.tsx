import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ApplicationDto, HistoryEntryDto, QueueRowDto, RecommendationDto } from '@whitebank/core/shared';

vi.mock('next/navigation', async () => {
  const s = await import('./test-support');
  return { useRouter: () => s.router, usePathname: () => s.nav.pathname, useSearchParams: () => new URLSearchParams() };
});

import { ApprovalQueue } from './components/approval-queue';
import { ApprovalReview } from './components/approval-review';
import { HistoryPanel } from './components/history-panel';
import { application, approvedDecision, fail, mockApi, problem, renderAs } from './test-support';

beforeEach(() => vi.clearAllMocks());

const rec = (over: Partial<RecommendationDto> = {}): RecommendationDto => ({
  id: 'r1', applicationId: 'app-1', decisionRecordId: 'd1', decision: 'counter_offer', amount: '120000.00', tenorMonths: 36,
  reasonCode: 'OV_MITIGATING_FACTORS', rationale: 'Stable income for six years', authorId: 'u1', authorName: 'Paolo Tan', createdAt: '2026-11-28T02:00:00.000Z', ...over,
});
const recommended = (over: Partial<ApplicationDto> = {}) =>
  application({ status: 'Recommended', amount: '200000.00', tenorMonths: 36, recommendation: rec(), authorityLimit: '1000000.00', ...over });
const reasons = [{ code: 'OV_MITIGATING_FACTORS', label: 'Mitigating factors' }, { code: 'OV_POLICY', label: 'Policy exception' }];
const routes = { 'GET /override-reasons': reasons };

const row = (over: Partial<QueueRowDto> = {}): QueueRowDto => ({
  applicationId: 'app-1', applicantName: 'Joel Cruz', amount: '200000.00', tenorMonths: 36, status: 'Recommended', primaryTrigger: 'RF_THIN_FILE', referredAt: null,
  recommendation: { decision: 'counter_offer', amount: '120000.00', tenorMonths: 36, reasonCode: 'OV_MITIGATING_FACTORS', authorName: 'Paolo Tan' },
  override: true, headroom: '880000.00', ...over,
});

describe('approver queue', () => {
  it('AC-F2-24 shows the recommended terms, the override and its reason code, the recommender and the headroom', async () => {
    mockApi({ 'GET /queues/approval': [row(), row({ applicationId: 'app-2', applicantName: 'Ana Reyes', headroom: '-100.00', status: 'Escalated' })] });
    renderAs('approver', <ApprovalQueue />);
    const link = await screen.findByRole('link', { name: /Joel Cruz/ });
    expect(link).toHaveTextContent('120,000.00 over 36 months');
    expect(link).toHaveTextContent('requested');
    expect(link).toHaveTextContent('Override OV_MITIGATING_FACTORS');
    expect(link).toHaveTextContent('Paolo Tan');
    expect(link).toHaveTextContent('Within your limit');
    expect(screen.getByRole('link', { name: /Ana Reyes/ })).toHaveTextContent('Above your limit');
    expect(screen.getByRole('heading', { level: 1, name: 'Approvals' })).toBeInTheDocument();
  });

  it('AC-F2-07 an empty queue says so in one line', async () => {
    mockApi({ 'GET /queues/approval': [] });
    renderAs('approver', <ApprovalQueue />);
    expect(await screen.findByText('No recommendations are waiting for you.')).toBeInTheDocument();
  });
});

describe('approver case', () => {
  it('AC-F2-12 shows the comparison above the buttons, confirms with the facts and approves', async () => {
    const api = mockApi({ ...routes, 'POST /applications/app-1/approval': recommended({ status: 'Approved' }) });
    renderAs('approver', <ApprovalReview application={recommended()} decision={approvedDecision} />);
    const table = screen.getByRole('table');
    const approve = screen.getByRole('button', { name: 'Approve' });
    expect(table.compareDocumentPosition(approve) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(within(table).getByRole('columnheader', { name: 'Counter-offer' })).toBeInTheDocument();
    expect(table).toHaveTextContent('Changed: lower than requested');
    expect(screen.getByText(/Recommended by/)).toHaveTextContent('Paolo Tan');
    expect(screen.getByText('Stable income for six years')).toBeInTheDocument();
    await userEvent.click(approve);
    const dialog = await screen.findByRole('alertdialog');
    expect(dialog).toHaveTextContent('Maria Santos');
    expect(dialog).toHaveTextContent('120,000.00');
    expect(dialog).toHaveTextContent('36 months');
    expect(dialog).toHaveTextContent('This sets the offer. The loan officer then marks it accepted.');
    expect(dialog).not.toHaveTextContent(/monthly|instalment/i);
    expect(api.sent('POST /applications/app-1/approval')).toHaveLength(0);
    await userEvent.click(within(dialog).getByRole('button', { name: 'Approve' }));
    await vi.waitFor(() => expect(api.sent('POST /applications/app-1/approval')).toHaveLength(1));
  });

  it('AC-F2-13 an approval above the limit shows one Escalated alert naming the limit and drops Approve', async () => {
    mockApi({ ...routes, 'POST /applications/app-1/approval': fail(403, problem(403, 'above your approval limit')) });
    renderAs('approver', <ApprovalReview application={recommended({ authorityLimit: '100000.00' })} decision={null} />);
    await userEvent.click(screen.getByRole('button', { name: 'Approve' }));
    await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Approve' }));
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Escalated: ');
    expect(alert).toHaveTextContent('120,000.00 is above your limit of');
    expect(alert).toHaveTextContent('100,000.00');
    expect(screen.getAllByRole('alert')).toHaveLength(1);
    expect(screen.queryByRole('button', { name: 'Approve' })).not.toBeInTheDocument();
  });

  it('AC-F2-13 an Escalated case shows the banner from the recorded escalation and no buttons', () => {
    mockApi(routes);
    const approval = { id: 'x', applicationId: 'app-1', decisionRecordId: 'd1', outcome: 'escalated' as const, approverId: 'u2', approverName: 'Rina Aquino', amount: '1000100.00', limit: '1000000.00', reasonCode: null, rationale: null, borrowerText: null, createdAt: '' };
    renderAs('approver', <ApprovalReview application={recommended({ status: 'Escalated', approval })} decision={null} />);
    expect(screen.getByRole('alert')).toHaveTextContent('1,000,100.00 is above your limit of');
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('AC-F2-15 her own recommendation is blocked with a plain reason and no buttons', () => {
    mockApi(routes);
    renderAs('approver', <ApprovalReview application={recommended({ recommendation: rec({ authorId: 'u2' }) })} decision={null} />);
    expect(screen.getByText(/another approver must decide/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Approve|Decline/ })).not.toBeInTheDocument();
  });

  it('AC-F2-16 the loan officer never sees the decision card', () => {
    mockApi(routes);
    const { container } = renderAs('loan_officer', <ApprovalReview application={recommended()} decision={null} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('AC-F2-17 declining asks for a reason and a rationale and sends both', async () => {
    const api = mockApi({ ...routes, 'POST /applications/app-1/decline': recommended({ status: 'Declined' }) });
    renderAs('approver', <ApprovalReview application={recommended()} decision={null} />);
    await userEvent.click(screen.getByRole('button', { name: 'Decline' }));
    const dialog = await screen.findByRole('alertdialog');
    expect(dialog).toHaveTextContent('cannot be undone');
    expect(within(dialog).getByRole('button', { name: 'Decline' })).toBeDisabled();
    await within(dialog).findByRole('option', { name: 'Policy exception' });
    await userEvent.selectOptions(within(dialog).getByLabelText('Reason (required)'), 'OV_POLICY');
    await userEvent.type(within(dialog).getByLabelText('Rationale (required)'), 'Outside policy limits');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Decline' }));
    await vi.waitFor(() => expect(api.sent('POST /applications/app-1/decline')).toHaveLength(1));
    expect(JSON.parse(api.sent('POST /applications/app-1/decline')[0].init!.body as string)).toEqual({ reasonCode: 'OV_POLICY', rationale: 'Outside policy limits' });
  });

  it('AC-F2-24 shows the override reason code and opens the evidence by default', () => {
    mockApi(routes);
    renderAs('approver', <ApprovalReview application={recommended()} decision={approvedDecision} />);
    expect(screen.getByText(/Reason OV_MITIGATING_FACTORS/)).toBeInTheDocument();
    expect(screen.getByText('Applicant and bureau').closest('details')).toHaveAttribute('open');
    expect(screen.getByText('Rules and score').closest('details')).toHaveAttribute('open');
  });
});

describe('history panel', () => {
  const entry = (over: Partial<HistoryEntryDto>): HistoryEntryDto => ({
    id: 'h', applicationId: 'app-1', actorType: 'user', actorName: 'Paolo Tan', action: 'recommend', fromStatus: 'Referred', toStatus: 'Recommended',
    note: null, simulated: false, createdAt: '2026-11-28T01:00:00.000Z', ...over,
  });
  it('AC-F2-21 lists actor, time, the override reason, the escalation amount and limit, and Simulated on system entries', () => {
    mockApi({});
    renderAs('loan_ops', (
      <HistoryPanel onRetry={() => {}} history={[
        entry({ id: 'h1', note: { decision: 'counter_offer', amount: '120000.00', tenorMonths: 36, reasonCode: 'OV_MITIGATING_FACTORS', rationale: 'Stable income' } }),
        entry({ id: 'h2', action: 'escalate', actorName: 'Rina Aquino', note: { amount: '1000100.00', limit: '1000000.00' } }),
        entry({ id: 'h3', action: 'decided', actorType: 'system', actorName: 'System', simulated: true }),
      ]} />
    ));
    const items = within(screen.getByRole('list')).getAllByRole('listitem');
    expect(items).toHaveLength(3);
    expect(items[0].querySelector('time')).toBeInTheDocument();
    expect(items[0]).toHaveTextContent('Paolo Tan: Recommended a counter-offer of');
    expect(items[0]).toHaveTextContent('Reason OV_MITIGATING_FACTORS');
    expect(items[1]).toHaveTextContent('Escalated');
    expect(items[1]).toHaveTextContent('1,000,100.00');
    expect(items[1]).toHaveTextContent('1,000,000.00');
    expect(items[2]).toHaveTextContent('System (simulated)');
  });
});
