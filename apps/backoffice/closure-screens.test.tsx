import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ApplicationDto, HistoryEntryDto } from '@whitebank/core/shared';

vi.mock('next/navigation', async () => {
  const s = await import('./test-support');
  return { useRouter: () => s.router, usePathname: () => s.nav.pathname, useSearchParams: () => new URLSearchParams() };
});

import { CaseClosure, ClosureNotice } from './components/case-closure';
import { HistoryPanel } from './components/history-panel';
import { OfferCard } from './components/offer-card';
import { application, fail, mockApi, problem, renderAs } from './test-support';

beforeEach(() => vi.clearAllMocks());

const closed = (kind: 'Withdrawn' | 'Cancelled' | 'Expired', over: Partial<ApplicationDto> = {}) =>
  application({
    status: kind,
    closure: { kind, reason: kind === 'Expired' ? 'Offer validity elapsed' : 'Borrower found another lender', byName: kind === 'Expired' ? null : 'Paolo Tan', at: '2026-11-29T03:00:00.000Z' },
    ...over,
  });

describe('AC-S2B-20 withdraw and cancel on the case view', () => {
  it('shows both to a loan officer on every withdrawable status', () => {
    for (const status of ['Auto-approved', 'Referred', 'Recommended', 'Approved', 'Escalated', 'Offer accepted', 'Pending booking approval'] as const) {
      const { unmount } = renderAs('loan_officer', <CaseClosure application={application({ status })} />);
      expect(screen.getByRole('button', { name: 'Withdraw case' })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Cancel case' })).toBeInTheDocument();
      unmount();
    }
  });

  it('shows neither to another role, on another status, or on a case under Compliance review', () => {
    for (const role of ['approver', 'loan_ops', 'loan_ops_supervisor', 'compliance', 'demo_operator'] as const) {
      const { unmount } = renderAs(role, <CaseClosure application={application({ status: 'Referred' })} />);
      expect(screen.queryByRole('button', { name: 'Withdraw case' })).toBeNull();
      unmount();
    }
    for (const status of ['Submitted', 'Booking failed', 'Booked', 'Declined', 'Withdrawn', 'Cancelled', 'Expired'] as const) {
      const { unmount } = renderAs('loan_officer', <CaseClosure application={application({ status })} />);
      expect(screen.queryByRole('button', { name: 'Withdraw case' })).toBeNull();
      unmount();
    }
    renderAs('loan_officer', <CaseClosure application={application({ status: 'Declined', readOnly: true })} />);
    expect(screen.queryByRole('button', { name: 'Cancel case' })).toBeNull();
  });

  it('asks for a reason: a blank one sends nothing and shows the field error, a filled one sends the request', async () => {
    const api = mockApi({ 'POST /applications/app-1/withdraw': closed('Withdrawn') });
    renderAs('loan_officer', <CaseClosure application={application({ status: 'Referred' })} />);
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Withdraw case' }));
    await vi.waitFor(() => expect(screen.getByLabelText('Reason')).toHaveFocus());
    await user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Withdraw case' }));
    expect(await screen.findByText('Write the reason for closing this case')).toBeInTheDocument();
    expect(screen.getByLabelText('Reason')).toHaveFocus();
    expect(api.sent('POST /applications/app-1/withdraw')).toHaveLength(0);
    expect(screen.getByRole('alertdialog')).toBeInTheDocument();

    await user.type(screen.getByLabelText('Reason'), '  Borrower found another lender ');
    await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Withdraw case' }));
    await vi.waitFor(() => expect(api.sent('POST /applications/app-1/withdraw')).toHaveLength(1));
    expect(JSON.parse(api.sent('POST /applications/app-1/withdraw')[0].init!.body as string)).toEqual({ reason: 'Borrower found another lender' });
  });

  it('cancelling the confirmation sends nothing', async () => {
    const api = mockApi({});
    renderAs('loan_officer', <CaseClosure application={application({ status: 'Approved' })} />);
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Cancel case' }));
    await user.type(await screen.findByLabelText('Reason'), 'Changed my mind');
    await user.click(screen.getByRole('button', { name: 'Keep case open' }));
    expect(api.calls).toHaveLength(0);
  });

  it('shows the API message when the case was closed by someone else', async () => {
    mockApi({ 'POST /applications/app-1/cancel': fail(409, problem(409, 'A case that is Withdrawn cannot be cancelled.')) });
    renderAs('loan_officer', <CaseClosure application={application({ status: 'Referred' })} />);
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Cancel case' }));
    await user.type(await screen.findByLabelText('Reason'), 'Bank stops this case');
    await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Cancel case' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('A case that is Withdrawn cannot be cancelled.');
    // The dialog stays open with the reason the officer typed, so a retry costs nothing.
    expect(screen.getByRole('alertdialog')).toBeInTheDocument();
    expect(screen.getByLabelText('Reason')).toHaveValue('Bank stops this case');
  });

  it('AC-S2B-22 the two actions wrap instead of overflowing on a narrow screen', () => {
    const { container } = renderAs('loan_officer', <CaseClosure application={application({ status: 'Referred' })} />);
    expect(container.querySelector('.flex-wrap')).not.toBeNull();
  });
});

describe('AC-S2B-21 closed and expiring cases', () => {
  it('says why a withdrawn or cancelled case is closed, who closed it and when', () => {
    for (const kind of ['Withdrawn', 'Cancelled'] as const) {
      const { unmount } = renderAs('loan_officer', <ClosureNotice application={closed(kind)} />);
      expect(screen.getByRole('status')).toHaveTextContent(`${kind} by Paolo Tan`);
      expect(screen.getByRole('status')).toHaveTextContent('Reason: Borrower found another lender');
      unmount();
    }
  });

  it('says the offer expired, and shows nothing for an open case', () => {
    const { unmount } = renderAs('loan_officer', <ClosureNotice application={closed('Expired')} />);
    expect(screen.getByRole('status')).toHaveTextContent(/The offer expired on .* without being accepted/);
    unmount();
    const { container } = renderAs('loan_officer', <ClosureNotice application={application()} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('shows the expiry on an open offer only', () => {
    const offer = { amount: '150000.00', tenorMonths: 24, annualRate: '12.00', expiresAt: '2026-12-06T01:00:00.000Z' };
    const { unmount } = renderAs('loan_officer', <OfferCard application={application({ status: 'Auto-approved', offer })} history={null} />);
    expect(screen.getByText(/Open for acceptance until/)).toBeInTheDocument();
    unmount();
    renderAs('loan_officer', <OfferCard application={application({ status: 'Offer accepted', offer })} history={null} />);
    expect(screen.queryByText(/Open for acceptance until/)).toBeNull();
  });

  it('does not call a lapsed offer open', () => {
    const offer = { amount: '150000.00', tenorMonths: 24, annualRate: '12.00', expiresAt: '2020-01-01T00:00:00.000Z' };
    renderAs('loan_officer', <OfferCard application={application({ status: 'Auto-approved', offer })} history={null} />);
    expect(screen.queryByText(/Open for acceptance until/)).toBeNull();
    expect(screen.getByText(/The offer period ended on/)).toHaveTextContent('It can no longer be accepted.');
  });

  it('lists the closure and the expiry in the history', () => {
    const entry = (over: Partial<HistoryEntryDto>): HistoryEntryDto => ({
      id: 'h', applicationId: 'app-1', actorType: 'user', actorName: 'Paolo Tan', action: 'Withdrawn', fromStatus: 'Referred', toStatus: 'Withdrawn',
      note: { reason: 'Borrower found another lender' }, simulated: false, createdAt: '2026-11-29T03:00:00.000Z', ...over,
    });
    renderAs('loan_officer', <HistoryPanel history={[entry({ id: 'h1' }), entry({ id: 'h2', actorType: 'system', actorName: 'system', action: 'Offer expired', fromStatus: 'Auto-approved', toStatus: 'Expired', note: null })]} onRetry={() => undefined} />);
    expect(screen.getByText(/Withdrew the case: Borrower found another lender/)).toBeInTheDocument();
    expect(screen.getByText(/The offer expired without being accepted/)).toBeInTheDocument();
  });
});
