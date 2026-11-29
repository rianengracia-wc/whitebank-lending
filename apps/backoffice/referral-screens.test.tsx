import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { OverrideReasonDto, QueueRowDto, RecommendationDto } from '@whitebank/core/shared';

vi.mock('next/navigation', async () => {
  const s = await import('./test-support');
  return { useRouter: () => s.router, usePathname: () => s.nav.pathname, useSearchParams: () => new URLSearchParams() };
});

import { OfferCard } from './components/offer-card';
import { ReferralQueue } from './components/referral-queue';
import { ReferralReview } from './components/referral-review';
import { application, approvedDecision, fail, mockApi, problem, renderAs } from './test-support';

beforeEach(() => vi.clearAllMocks());

const referredAt = new Date(Date.now() - 3 * 3_600_000).toISOString();
const referred = application({
  status: 'Referred',
  amount: '200000.00',
  tenorMonths: 36,
  referral: { primaryTrigger: 'RF_THIN_FILE', referredAt, triggers: [{ code: 'RF_THIN_FILE', staffText: 'Thin file', borrowerText: '' }] },
});
const decision = { ...approvedDecision, outcome: 'refer' as const, ruleResults: [{ rule: 'age' as const, passed: true }, { rule: 'debt_to_income' as const, passed: false }] };
const reasons: OverrideReasonDto[] = [{ code: 'OV_MITIGATING_FACTORS', label: 'Mitigating factors' }];
const rec: RecommendationDto = {
  id: 'r1', applicationId: 'app-1', decisionRecordId: 'd1', decision: 'counter_offer', amount: '120000.00', tenorMonths: 36,
  reasonCode: 'OV_MITIGATING_FACTORS', rationale: 'Stable income, short file', authorId: 'u1', authorName: 'Paolo Tan', createdAt: '2026-11-28T03:00:00.000Z',
};
const row = (over: Partial<QueueRowDto> = {}): QueueRowDto => ({
  applicationId: 'app-1', applicantName: 'Maria Santos', amount: '200000.00', tenorMonths: 36, status: 'Referred',
  primaryTrigger: 'RF_THIN_FILE', referredAt, recommendation: null, override: false, headroom: null, ...over,
});

describe('referral queue', () => {
  it('AC-F2-04 lists referred cases as links to the case with trigger and amount in the name', async () => {
    mockApi({ 'GET /queues/referral': [row(), row({ applicationId: 'app-2', applicantName: 'Joel Cruz' })] });
    renderAs('loan_officer', <ReferralQueue />);
    const link = await screen.findByRole('link', { name: /Maria Santos, Thin credit file, .*200,000\.00 over 36 months/ });
    expect(link).toHaveAttribute('href', '/applications/app-1?from=referrals');
    expect(screen.getByText('2 referred cases')).toBeInTheDocument();
    expect(screen.getAllByText('Referred').length).toBeGreaterThan(0);
  });

  it('AC-F2-22 shows the elapsed time and the one business day target', async () => {
    mockApi({ 'GET /queues/referral': [row()] });
    renderAs('loan_officer', <ReferralQueue />);
    expect(await screen.findByText(/referred 3 h ago/)).toBeInTheDocument();
    expect(screen.getByText(/target 1 business day/)).toBeInTheDocument();
  });

  it('AC-F2-04 says so when there are no referred cases', async () => {
    mockApi({ 'GET /queues/referral': [] });
    renderAs('loan_officer', <ReferralQueue />);
    expect(await screen.findByText('No referred cases. New referrals appear here.')).toBeInTheDocument();
  });
});

describe('referral review', () => {
  const routes = () => ({ 'GET /override-reasons': reasons });
  const open = () => renderAs('loan_officer', <ReferralReview application={referred} decision={decision} />);

  it('AC-F2-06 shows the trigger, applicant facts, rules, score, reason codes and bureau summary', async () => {
    mockApi(routes());
    open();
    expect(screen.getByText(/Referred because the credit file is thin/)).toBeInTheDocument();
    expect(screen.getByText('Monthly income')).toBeInTheDocument();
    expect(screen.getByText(/Debt-to-income ratio/)).toBeInTheDocument();
    expect(screen.getByText(/Score 742, grade A/)).toBeInTheDocument();
    expect(screen.getByText('Score in the approval band')).toBeInTheDocument();
    expect(screen.getByText('Full file')).toBeInTheDocument();
    await screen.findByRole('option', { name: 'Mitigating factors' });
  });

  it('AC-F2-22 shows the SLA target and elapsed time as information', () => {
    mockApi(routes());
    open();
    expect(screen.getByText(/Target: 1 business day; referred 3 h ago/)).toBeInTheDocument();
  });

  it('AC-F2-08 renders nothing for other roles or other statuses', () => {
    mockApi(routes());
    const { container, unmount } = renderAs('approver', <ReferralReview application={referred} decision={decision} />);
    expect(container).toBeEmptyDOMElement();
    unmount();
    const r = renderAs('loan_officer', <ReferralReview application={application()} decision={decision} />);
    expect(r.container).toBeEmptyDOMElement();
  });

  async function fillCounter() {
    await screen.findByRole('option', { name: 'Mitigating factors' });
    await userEvent.click(screen.getByLabelText('Counter-offer'));
    await userEvent.type(screen.getByLabelText(/Amount/), '120000.00');
    await userEvent.type(screen.getByLabelText('Tenor (months)'), '36');
    await userEvent.selectOptions(screen.getByLabelText('Reason'), 'OV_MITIGATING_FACTORS');
    await userEvent.type(screen.getByLabelText('Rationale'), 'Stable income, short file');
  }

  it('AC-F2-09 amount and tenor appear only for a counter-offer', async () => {
    mockApi(routes());
    open();
    expect(screen.queryByLabelText('Tenor (months)')).not.toBeInTheDocument();
    await userEvent.click(screen.getByLabelText('Counter-offer'));
    expect(screen.getByLabelText('Tenor (months)')).toBeInTheDocument();
  });

  it('AC-F2-10 a missing reason and short rationale show beside their fields and send nothing', async () => {
    const api = mockApi({ ...routes(), 'POST /applications/app-1/recommendation': rec });
    open();
    await userEvent.click(screen.getByLabelText('Decline'));
    await userEvent.type(screen.getByLabelText('Rationale'), 'short');
    expect(screen.getByText('5 characters, at least 10')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Send recommendation' }));
    expect(await screen.findByText('Choose a reason', { selector: 'p' })).toBeInTheDocument();
    expect(screen.getByLabelText('Reason')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByText('Write at least 10 characters')).toBeInTheDocument();
    expect(api.sent('POST /applications/app-1/recommendation')).toHaveLength(0);
  });

  it('AC-F2-08 confirms with the terms, sends the body, then shows a read-only summary', async () => {
    const api = mockApi({ ...routes(), 'POST /applications/app-1/recommendation': rec });
    open();
    await fillCounter();
    await userEvent.click(screen.getByRole('button', { name: 'Send recommendation' }));
    const dialog = await screen.findByRole('alertdialog');
    expect(within(dialog).getByText(/120,000\.00 over 36 months, against the request .*200,000\.00 over 36 months/)).toBeInTheDocument();
    expect(within(dialog).getByText(/You cannot change a recommendation/)).toBeInTheDocument();
    expect(api.sent('POST /applications/app-1/recommendation')).toHaveLength(0);
    await userEvent.click(within(dialog).getByRole('button', { name: 'Send recommendation' }));
    expect(await screen.findByText('Waiting for the approver')).toBeInTheDocument();
    expect(JSON.parse(api.sent('POST /applications/app-1/recommendation')[0].init!.body as string)).toEqual({
      decision: 'counter_offer', amount: '120000.00', tenorMonths: 36, reasonCode: 'OV_MITIGATING_FACTORS', rationale: 'Stable income, short file',
    });
    expect(screen.queryByRole('button', { name: 'Send recommendation' })).not.toBeInTheDocument();
  });

  it('AC-F2-09 an API field error appears beside its field and the values are kept', async () => {
    mockApi({
      ...routes(),
      'POST /applications/app-1/recommendation': fail(422, problem(422, 'The request is not valid.', [{ field: 'amount', message: 'The amount is above the product maximum.' }])),
    });
    open();
    await fillCounter();
    await userEvent.click(screen.getByRole('button', { name: 'Send recommendation' }));
    await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Send recommendation' }));
    await screen.findByText('The amount is above the product maximum.');
    expect(screen.getByLabelText(/Amount/)).toHaveAccessibleDescription(/above the product maximum/);
    expect(screen.getByLabelText(/Amount/)).toHaveValue('120000.00');
  });

  it('AC-F2-08 a 409 shows a plain message with a link to the case', async () => {
    mockApi({ ...routes(), 'POST /applications/app-1/recommendation': fail(409, problem(409, 'This case was already recommended.')) });
    open();
    await fillCounter();
    await userEvent.click(screen.getByRole('button', { name: 'Send recommendation' }));
    await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Send recommendation' }));
    expect(await screen.findByText(/already recommended/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Open the case' })).toHaveAttribute('href', '/applications/app-1');
  });

  it('AC-F2-08 a recommended case shows the read-only summary', async () => {
    mockApi(routes());
    renderAs('loan_officer', <ReferralReview application={application({ status: 'Recommended', recommendation: rec })} decision={decision} />);
    expect(screen.getByText('Waiting for the approver')).toBeInTheDocument();
    expect(await screen.findByText('Mitigating factors')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Send recommendation' })).not.toBeInTheDocument();
  });
});

describe('offer card', () => {
  it('AC-F2-18 before approval says why the offer is not available, as text', () => {
    mockApi({});
    renderAs('loan_officer', <OfferCard application={application({ status: 'Recommended' })} history={null} />);
    expect(screen.getByText('The offer is not available until the approver approves it.')).toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('AC-F2-18 a counter-offer shows the offered terms beside the request with changes marked', () => {
    mockApi({});
    renderAs('loan_officer', <OfferCard application={application({ status: 'Approved', amount: '200000.00', tenorMonths: 36, offer: { amount: '120000.00', tenorMonths: 36, annualRate: '12.00', expiresAt: null } })} history={null} />);
    expect(screen.getByText('Offered')).toBeInTheDocument();
    expect(screen.getByText('Requested')).toBeInTheDocument();
    expect(screen.getAllByText('changed')).toHaveLength(1);
    expect(screen.getByText(/120,000\.00/)).toBeInTheDocument();
  });

  it('AC-F2-18 an accepted offer shows who, when and the Simulated label', () => {
    mockApi({});
    renderAs('loan_officer', <OfferCard application={application({ status: 'Offer accepted', offerAcceptedAt: '2026-11-28T05:00:00.000Z', offerAcceptedBy: 'Paolo Tan' })} history={null} />);
    expect(screen.getByText(/Accepted by Paolo Tan/)).toBeInTheDocument();
    expect(screen.getByText('Simulated')).toBeInTheDocument();
  });
});

