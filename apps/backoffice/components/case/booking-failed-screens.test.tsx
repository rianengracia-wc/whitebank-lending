import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { BookingFailedRowDto } from '@whitebank/core/shared';

vi.mock('next/navigation', async () => {
  const s = await import('../../test-support');
  return { useRouter: () => s.router, usePathname: () => s.nav.pathname, useSearchParams: () => new URLSearchParams() };
});

import { BookingFailedPanel } from './booking-failed-panel';
import { BookingFailedQueue } from '../booking-failed/booking-failed-queue';
import { application, fail, loan, mockApi, problem, renderAs } from '../../test-support';

beforeEach(() => vi.clearAllMocks());

const row: BookingFailedRowDto = {
  applicationId: 'app-1', applicantName: 'Maria Santos', amount: '150000.00', tenorMonths: 24,
  lastFailedAt: new Date(Date.now() - 12 * 60_000).toISOString(), attempts: 3, lastFailureReason: 'Core timed out', idempotencyKeyRef: 'bk-7f3a',
};
const failed = application({
  status: 'Booking failed',
  bookingFailure: { attempts: 3, lastFailureReason: 'Core timed out', lastFailedAt: row.lastFailedAt, idempotencyKeyRef: 'bk-7f3a' },
});

describe('booking failed queue', () => {
  it('AC-S3-33 lists failed bookings with reason, attempts and key reference as a link to the case', async () => {
    mockApi({ 'GET /queues/booking-failed': [row] });
    renderAs('loan_ops', <BookingFailedQueue />);
    const link = await screen.findByRole('link', { name: /Maria Santos, .*150,000\.00 over 24 months, Core timed out/ });
    expect(link).toHaveAttribute('href', '/applications/app-1?from=booking-failed');
    expect(screen.getByText('3 attempts, last 12 min ago')).toBeInTheDocument();
    expect(screen.getByText('Key bk-7f3a')).toBeInTheDocument();
    expect(screen.getByText('1 booking needs attention')).toBeInTheDocument();
  });

  it('AC-S3-33 says so when nothing failed', async () => {
    mockApi({ 'GET /queues/booking-failed': [] });
    renderAs('loan_ops', <BookingFailedQueue />);
    expect(await screen.findByText('No failed bookings. A booking that the core does not confirm appears here.')).toBeInTheDocument();
  });

  it('AC-S3-33 shows the problem detail with Try again on error', async () => {
    mockApi({ 'GET /queues/booking-failed': fail(500, problem(500, 'Queue unavailable')) });
    renderAs('loan_ops', <BookingFailedQueue />);
    expect(await screen.findByText('Queue unavailable')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /try again/i })).toBeInTheDocument();
  });
});

describe('failed booking panel', () => {
  it('AC-S3-33 shows the facts and Retry booking to loan ops', () => {
    mockApi({});
    renderAs('loan_ops', <BookingFailedPanel application={failed} />);
    expect(screen.getByRole('alert')).toHaveTextContent('Nothing was booked.');
    expect(screen.getByText('Core timed out')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Retry booking for Maria Santos/ })).toBeInTheDocument();
  });

  it('AC-S3-33 shows the supervisor the facts and the note, without Retry', () => {
    mockApi({});
    renderAs('loan_ops_supervisor', <BookingFailedPanel application={failed} />);
    expect(screen.getByText('Only loan operations can retry a booking.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Retry booking/ })).not.toBeInTheDocument();
  });

  it('AC-S3-33 shows the problem detail when the core still refuses', async () => {
    const api = mockApi({ 'POST /applications/app-1/booking/retry': fail(503, problem(503, 'Core unavailable')) });
    renderAs('loan_ops', <BookingFailedPanel application={failed} />);
    await userEvent.click(screen.getByRole('button', { name: /^Retry booking for/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Retry booking' }));
    expect(await screen.findByText(/Core unavailable.*Your approval and the key are unchanged/)).toBeInTheDocument();
    expect(api.sent('POST /applications/app-1/booking/retry')).toHaveLength(1);
  });

  it('AC-S3-33 retries once and reports the account', async () => {
    const api = mockApi({ 'POST /applications/app-1/booking/retry': loan });
    renderAs('loan_ops', <BookingFailedPanel application={failed} />);
    await userEvent.click(screen.getByRole('button', { name: /^Retry booking for/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Retry booking' }));
    expect(await screen.findByText('Booked: account LN-0000001')).toBeInTheDocument();
    expect(api.sent('POST /applications/app-1/booking/retry')).toHaveLength(1);
  });
});

describe('S15a the retry confirmation names the terms in force', () => {
  it('AC-S15A-05 a counter-offer case is retried at its offered amount and tenor', async () => {
    mockApi({});
    const joel = { ...failed, amount: '200000.00', tenorMonths: 36, offer: { amount: '120000.00', tenorMonths: 36, annualRate: '12.00', expiresAt: null } };
    renderAs('loan_ops', <BookingFailedPanel application={joel} />);
    await userEvent.click(screen.getByRole('button', { name: /^Retry booking for/ }));
    expect(screen.getByText(/120,000\.00 over 36 months/)).toBeInTheDocument();
    expect(screen.queryByText(/200,000/)).not.toBeInTheDocument();
  });
});
