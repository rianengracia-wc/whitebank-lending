import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, within } from '@testing-library/react';

vi.mock('next/navigation', async () => {
  const s = await import('../../test-support');
  return { useRouter: () => s.router, usePathname: () => s.nav.pathname, useSearchParams: () => new URLSearchParams() };
});

import { ApplicationsList } from './applications-list';
import { Summary } from '../shared/case-actions';
import { application, mockApi, renderAs } from '../../test-support';

/** Joel: requested 200,000.00 over 36 months, offered 120,000.00 over 36 months (the counter-offer). */
const joel = (over = {}) =>
  application({
    amount: '200000.00',
    tenorMonths: 36,
    applicantName: 'Joel Cruz',
    offer: { amount: '120000.00', tenorMonths: 36, annualRate: '12.00', expiresAt: null },
    ...over,
  });
const rowOf = (name: string) => screen.getByText(name).closest('li') as HTMLElement;

beforeEach(() => window.history.replaceState(null, '', '/applications'));

describe('applications list shows the terms in force', () => {
  it('AC-S15A-02 a counter-offer case shows the offered amount in Offer accepted, Pending booking approval and Booked, never the request', async () => {
    mockApi({
      'GET /applications': [
        joel({ id: 'a1', applicantName: 'Joel One', status: 'Offer accepted' }),
        joel({ id: 'a2', applicantName: 'Joel Two', status: 'Pending booking approval' }),
        joel({ id: 'a3', applicantName: 'Joel Three', status: 'Booked' }),
      ],
    });
    renderAs('loan_officer', <ApplicationsList />);
    await screen.findByText('Joel One');
    for (const name of ['Joel One', 'Joel Two', 'Joel Three']) {
      const row = within(rowOf(name));
      expect(row.getByText('PHP 120,000.00')).toBeInTheDocument();
      expect(row.getByText(/36 months/)).toBeInTheDocument();
      expect(row.queryByText(/200,000/)).not.toBeInTheDocument();
    }
  });

  it('AC-S15A-02 an offered tenor that differs from the request is the tenor shown', async () => {
    mockApi({ 'GET /applications': [joel({ id: 'a1', status: 'Offer accepted', offer: { amount: '120000.00', tenorMonths: 24, annualRate: '12.00', expiresAt: null } })] });
    renderAs('loan_officer', <ApplicationsList />);
    await screen.findByText('Joel Cruz');
    expect(within(rowOf('Joel Cruz')).getByText(/24 months/)).toBeInTheDocument();
    expect(within(rowOf('Joel Cruz')).queryByText(/36 months/)).not.toBeInTheDocument();
  });

  it('AC-S15A-06 a case with no offer shows its request', async () => {
    mockApi({ 'GET /applications': [joel({ id: 'a1', status: 'Referred', offer: null }), application({ id: 'a2', applicantName: 'Maria Santos', status: 'Auto-approved' })] });
    renderAs('loan_officer', <ApplicationsList />);
    await screen.findByText('Joel Cruz');
    expect(within(rowOf('Joel Cruz')).getByText('PHP 200,000.00')).toBeInTheDocument();
    expect(within(rowOf('Maria Santos')).getByText('PHP 150,000.00')).toBeInTheDocument();
  });

  it('AC-S15A-04 the confirmation of the same case says what the row says', async () => {
    mockApi({ 'GET /applications': [joel({ id: 'a1', status: 'Offer accepted' })] });
    const view = renderAs('loan_officer', <ApplicationsList />);
    await screen.findByText('Joel Cruz');
    expect(within(rowOf('Joel Cruz')).getByText('PHP 120,000.00')).toBeInTheDocument();
    view.unmount();
    // The Summary is what the Accept offer dialog shows; alone in the document, exactly one amount and it is the offered one.
    renderAs('loan_officer', <Summary application={joel({ status: 'Offer accepted' })} />);
    expect(screen.getByText('PHP 120,000.00')).toBeInTheDocument();
    expect(screen.getByText(/36 months at/)).toBeInTheDocument();
  });
});
