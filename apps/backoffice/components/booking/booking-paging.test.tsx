import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ApplicationDto } from '@whitebank/core/shared';

vi.mock('next/navigation', async () => {
  const s = await import('../../test-support');
  return { useRouter: () => s.router, usePathname: () => s.nav.pathname, useSearchParams: () => new URLSearchParams() };
});

import { BookingQueue } from './booking-queue';
import { application, mockApi, renderAs } from '../../test-support';

const rows = (n: number, status: ApplicationDto['status'], prefix: string) =>
  Array.from({ length: n }, (_, i) => application({ id: `${prefix}${i + 1}`, status, applicantName: `${prefix} ${String(i + 1).padStart(3, '0')}` }));

const queue = () => [...rows(40, 'Offer accepted', 'Ready'), ...rows(3, 'Pending booking approval', 'Wait'), ...rows(60, 'Booked', 'Done')];
const READY = 'GET /applications?status=Offer%20accepted';
const WAITING = 'GET /applications?status=Pending%20booking%20approval';
const BOOKED = 'GET /applications?status=Booked';

describe('booking queue paging', () => {
  beforeEach(() => window.history.replaceState(null, '', '/booking'));

  it('AC-S14A-18 each group shows its own total and at most 25 rows', async () => {
    mockApi({ 'GET /applications': queue() });
    renderAs('loan_ops', <BookingQueue />);
    expect(await screen.findByText('Ready 001')).toBeInTheDocument();
    expect(await screen.findByText('Done 001')).toBeInTheDocument();
    expect(screen.getByLabelText('40 cases')).toBeInTheDocument();
    expect(screen.getByLabelText('3 cases')).toBeInTheDocument();
    expect(screen.getByLabelText('60 cases')).toBeInTheDocument();
    expect(screen.getByText('Ready 025')).toBeInTheDocument();
    expect(screen.queryByText('Ready 026')).not.toBeInTheDocument();
    expect(screen.getByText('Done 025')).toBeInTheDocument();
    expect(screen.queryByText('Done 026')).not.toBeInTheDocument();
    expect(screen.getByRole('navigation', { name: 'Ready to prepare pages' })).toHaveTextContent('Showing 1 to 25 of 40');
    expect(screen.getByRole('navigation', { name: 'Waiting for approval pages' })).toHaveTextContent('Showing 1 to 3 of 3');
    expect(screen.getByRole('navigation', { name: 'Booked pages' })).toHaveTextContent('Showing 1 to 25 of 60');
  });

  it('AC-S14A-18 moving Booked to page 2 requests offset=25 for Booked only', async () => {
    const api = mockApi({ 'GET /applications': queue() });
    renderAs('loan_ops', <BookingQueue />);
    await screen.findByText('Done 001');
    const readyReads = api.sent(READY).length;
    const waitingReads = api.sent(WAITING).length;
    await userEvent.click(within(screen.getByRole('navigation', { name: 'Booked pages' })).getByRole('button', { name: 'Next page' }));
    expect(await screen.findByText('Done 026')).toBeInTheDocument();
    expect(api.sent(BOOKED).some((c) => c.url.includes('offset=25'))).toBe(true);
    expect(api.sent(READY)).toHaveLength(readyReads);
    expect(api.sent(WAITING)).toHaveLength(waitingReads);
    expect(screen.getByText('Ready 001')).toBeInTheDocument();
    expect(screen.getByRole('navigation', { name: 'Ready to prepare pages' })).toHaveTextContent('Showing 1 to 25 of 40');
    expect(window.location.search).toContain('bookedPage=2');
    expect(window.location.search).not.toContain('readyPage');
  });

  it('AC-S14A-20 an action reloads every visible group on its current page', async () => {
    const api = mockApi({
      'GET /applications': queue(),
      'POST /applications/Ready1/booking': application({ id: 'Ready1', status: 'Pending booking approval' }),
    });
    renderAs('loan_ops', <BookingQueue />);
    await screen.findByText('Done 001');
    await userEvent.click(within(screen.getByRole('navigation', { name: 'Booked pages' })).getByRole('button', { name: 'Next page' }));
    await screen.findByText('Done 026');
    const before = [READY, WAITING, BOOKED].map((k) => api.sent(k).length);
    const row = screen.getByText('Ready 001').closest('li') as HTMLElement;
    await userEvent.click(within(row).getByRole('button', { name: 'Prepare booking' }));
    await userEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Prepare booking' }));
    await waitFor(() => [READY, WAITING, BOOKED].forEach((k, i) => expect(api.sent(k).length).toBeGreaterThan(before[i]!)));
    expect(api.sent(BOOKED).at(-1)!.url).toContain('offset=25');
  });
});
