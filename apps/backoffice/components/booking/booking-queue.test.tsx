import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

vi.mock('next/navigation', async () => {
  const s = await import('../../test-support');
  return { useRouter: () => s.router, usePathname: () => s.nav.pathname, useSearchParams: () => new URLSearchParams() };
});

import { BookingQueue } from './booking-queue';
import { application, mockApi, renderAs } from '../../test-support';

/** Joel: requested 200,000.00 over 36 months, offered 120,000.00 over 36 months (the counter-offer); Lia's offer has a shorter tenor. */
const offer = (amount: string, tenorMonths: number) => ({ amount, tenorMonths, annualRate: '12.00', expiresAt: null });
const joel = (id: string, status: 'Offer accepted' | 'Pending booking approval' | 'Booked') =>
  application({ id, applicantName: `Joel ${id}`, amount: '200000.00', tenorMonths: 36, status, offer: offer('120000.00', 36) });
const queue = () => [
  joel('ready', 'Offer accepted'),
  joel('wait', 'Pending booking approval'),
  joel('done', 'Booked'),
  application({ id: 'lia', applicantName: 'Lia Gomez', amount: '200000.00', tenorMonths: 36, status: 'Offer accepted', offer: offer('90000.00', 24) }),
];
const rowOf = (name: string) => screen.getByText(name).closest('li') as HTMLElement;

beforeEach(() => window.history.replaceState(null, '', '/booking'));

describe.each(['loan_ops', 'loan_ops_supervisor'] as const)('booking queue as %s', (role) => {
  it('AC-S15A-03 every group shows the offered terms, not the request', async () => {
    mockApi({ 'GET /applications': queue() });
    renderAs(role, <BookingQueue />);
    await screen.findByText('Joel ready');
    for (const name of ['Joel ready', 'Joel wait', 'Joel done']) {
      expect(within(rowOf(name)).getByText('PHP 120,000.00')).toBeInTheDocument();
      expect(within(rowOf(name)).getByText(/over 36 months/)).toBeInTheDocument();
      expect(within(rowOf(name)).queryByText(/200,000/)).not.toBeInTheDocument();
    }
    expect(within(rowOf('Lia Gomez')).getByText('PHP 90,000.00')).toBeInTheDocument();
    expect(within(rowOf('Lia Gomez')).getByText(/over 24 months/)).toBeInTheDocument();
  });
});

describe('booking queue actions follow the role', () => {
  it('AC-S15A-14 loan ops has Prepare booking on a Ready row and no Approve booking', async () => {
    mockApi({ 'GET /applications': queue() });
    renderAs('loan_ops', <BookingQueue />);
    await screen.findByText('Joel ready');
    expect(within(rowOf('Joel ready')).getByRole('button', { name: 'Prepare booking' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Approve booking' })).not.toBeInTheDocument();
  });

  it('AC-S15A-14 the supervisor has no Prepare booking button and Approve booking on the waiting row', async () => {
    mockApi({ 'GET /applications': queue() });
    renderAs('loan_ops_supervisor', <BookingQueue />);
    await screen.findByText('Joel ready');
    expect(screen.queryByRole('button', { name: 'Prepare booking' })).not.toBeInTheDocument();
    expect(within(rowOf('Joel wait')).getByRole('button', { name: 'Approve booking' })).toBeInTheDocument();
  });

  it('AC-S15A-04 the Prepare and Approve confirmations say what their row says', async () => {
    mockApi({ 'GET /applications': queue() });
    renderAs('loan_ops', <BookingQueue />);
    await screen.findByText('Joel ready');
    await userEvent.click(within(rowOf('Joel ready')).getByRole('button', { name: 'Prepare booking' }));
    const dialog = within(screen.getByRole('alertdialog'));
    expect(dialog.getByText('PHP 120,000.00')).toBeInTheDocument();
    expect(dialog.getByText(/36 months at/)).toBeInTheDocument();
  });

  it('AC-S15A-04 the Prepare confirmation of a case with a shorter offered tenor says that tenor', async () => {
    mockApi({ 'GET /applications': queue() });
    renderAs('loan_ops', <BookingQueue />);
    await screen.findByText('Lia Gomez');
    await userEvent.click(within(rowOf('Lia Gomez')).getByRole('button', { name: 'Prepare booking' }));
    const dialog = within(screen.getByRole('alertdialog'));
    expect(dialog.getByText('PHP 90,000.00')).toBeInTheDocument();
    expect(dialog.getByText(/24 months at/)).toBeInTheDocument();
  });

  it('AC-S15A-04 the supervisor confirmation of an Approve says the offered terms', async () => {
    mockApi({ 'GET /applications': queue() });
    renderAs('loan_ops_supervisor', <BookingQueue />);
    await screen.findByText('Joel wait');
    await userEvent.click(within(rowOf('Joel wait')).getByRole('button', { name: 'Approve booking' }));
    const dialog = within(screen.getByRole('alertdialog'));
    expect(dialog.getByText('PHP 120,000.00')).toBeInTheDocument();
    expect(dialog.getByText(/36 months at/)).toBeInTheDocument();
  });
});
