import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen } from '@testing-library/react';
import type { BookingFailedRowDto } from '@whitebank/core/shared';

vi.mock('next/navigation', async () => {
  const s = await import('../../test-support');
  return { useRouter: () => s.router, usePathname: () => s.nav.pathname, useSearchParams: () => new URLSearchParams() };
});

import { BookingFailedQueue } from './booking-failed-queue';
import { mockApi, renderAs } from '../../test-support';

beforeEach(() => window.history.replaceState(null, '', '/booking-failed'));

/** The API sends the offered terms in this row (`offered_amount`): Joel's counter-offer, not the PHP 200,000.00 he asked for. */
const joel: BookingFailedRowDto = {
  applicationId: 'app-joel', applicantName: 'Joel Cruz', amount: '120000.00', tenorMonths: 36,
  lastFailedAt: new Date(Date.now() - 12 * 60_000).toISOString(), attempts: 3, lastFailureReason: 'Core timed out', idempotencyKeyRef: 'bk-1',
};

describe('booking failed queue shows the terms in force', () => {
  it('AC-S15A-05 a counter-offer case shows the offered amount and tenor', async () => {
    mockApi({ 'GET /queues/booking-failed': [joel] });
    renderAs('loan_ops', <BookingFailedQueue />);
    expect(await screen.findByRole('link', { name: /Joel Cruz, .*120,000\.00 over 36 months/ })).toBeInTheDocument();
    expect(screen.queryByText(/200,000/)).not.toBeInTheDocument();
  });
});
