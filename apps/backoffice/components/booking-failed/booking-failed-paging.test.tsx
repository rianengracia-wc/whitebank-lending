import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { BookingFailedRowDto } from '@whitebank/core/shared';

vi.mock('next/navigation', async () => {
  const s = await import('../../test-support');
  return { useRouter: () => s.router, usePathname: () => s.nav.pathname, useSearchParams: () => new URLSearchParams() };
});

import { BookingFailedQueue } from './booking-failed-queue';
import { fail, mockApi, problem, renderAs } from '../../test-support';

beforeEach(() => {
  vi.clearAllMocks();
  window.history.replaceState(null, '', '/');
});

const make = (n: number): BookingFailedRowDto[] =>
  Array.from({ length: n }, (_, i) => ({
    applicationId: `app-${i}`, applicantName: `Applicant ${i}`, amount: '150000.00', tenorMonths: 24,
    lastFailedAt: new Date(Date.now() - 12 * 60_000).toISOString(), attempts: 3, lastFailureReason: 'Core timed out', idempotencyKeyRef: `bk-${i}`,
  }));
const pager = () => screen.queryByRole('navigation', { name: 'Booking failed pages' });
const queueLinks = () => screen.getAllByRole('link').filter((a) => a.getAttribute('href')?.includes('from=booking-failed'));

describe('booking failed queue paging', () => {
  it('AC-S14A-17 no rows keeps the empty state and shows no pager', async () => {
    mockApi({ 'GET /queues/booking-failed': [] });
    renderAs('loan_ops', <BookingFailedQueue />);
    expect(await screen.findByText('No failed bookings. A booking that the core does not confirm appears here.')).toBeInTheDocument();
    expect(pager()).toBeNull();
  });

  it('AC-S14A-17 one row and exactly 25 rows keep the list with only the count line', async () => {
    mockApi({ 'GET /queues/booking-failed': make(1) });
    const one = renderAs('loan_ops', <BookingFailedQueue />);
    expect(await screen.findByText('Showing 1 to 1 of 1')).toBeInTheDocument();
    expect(screen.getByText('1 booking needs attention')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Next page' })).toBeNull();
    one.unmount();
    mockApi({ 'GET /queues/booking-failed': make(25) });
    renderAs('loan_ops', <BookingFailedQueue />);
    expect(await screen.findByText('Showing 1 to 25 of 25')).toBeInTheDocument();
    expect(queueLinks()).toHaveLength(25);
    expect(screen.queryByRole('button', { name: 'Next page' })).toBeNull();
  });

  it('AC-S14A-17 26 rows or more shows the full pager and Next asks for the next window', async () => {
    const api = mockApi({ 'GET /queues/booking-failed': make(30) });
    renderAs('loan_ops', <BookingFailedQueue />);
    expect(await screen.findByText('Showing 1 to 25 of 30')).toBeInTheDocument();
    expect(queueLinks()).toHaveLength(25);
    await userEvent.click(screen.getByRole('button', { name: 'Next page' }));
    expect(await screen.findByText('Showing 26 to 30 of 30')).toBeInTheDocument();
    expect(api.calls.some((c) => c.url.includes('/queues/booking-failed') && c.url.includes('offset=25'))).toBe(true);
    expect(queueLinks()).toHaveLength(5);
  });

  it('AC-S14A-19 a page past the end is corrected to the last page', async () => {
    window.history.replaceState(null, '', '/?page=9');
    mockApi({ 'GET /queues/booking-failed': make(30) });
    renderAs('loan_ops', <BookingFailedQueue />);
    expect(await screen.findByText('Showing 26 to 30 of 30')).toBeInTheDocument();
    await waitFor(() => expect(window.location.search).toBe('?page=2'));
  });

  it('AC-S14A-17 an error keeps the alert with retry', async () => {
    mockApi({ 'GET /queues/booking-failed': fail(500, problem(500, 'Queue unavailable')) });
    renderAs('loan_ops', <BookingFailedQueue />);
    expect(await screen.findByText('Queue unavailable')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /try again/i }).length).toBeGreaterThan(0);
  });
});
