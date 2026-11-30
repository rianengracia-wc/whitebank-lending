import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, within } from '@testing-library/react';
import type { BookingReconciliationDto } from '@whitebank/core/shared';

vi.mock('next/navigation', async () => {
  const s = await import('../../test-support');
  return { useRouter: () => s.router, usePathname: () => s.nav.pathname, useSearchParams: () => new URLSearchParams() };
});

import { BookingFailedQueue } from './booking-failed-queue';
import { ReconciliationSection } from './reconciliation-section';
import { fail, mockApi, problem, renderAs } from '../../test-support';

beforeEach(() => vi.clearAllMocks());

const BASIS = 'Simulated check of our own stored records. It is not a comparison with the core.';
const report = (over: Partial<BookingReconciliationDto> = {}): BookingReconciliationDto => ({
  simulated: true, basis: BASIS, generatedAt: '2026-11-30T07:05:00.000Z', checked: 5, consistent: 4,
  mismatches: [{
    applicationId: 'abcd1234-0000', applicantName: 'Ana Reyes', status: 'Booked',
    findings: [{ code: 'DISBURSEMENT_MISMATCH', message: 'The disbursed amount differs from the loan amount.', expected: '150000.00', found: '149999.99' }],
  }],
  failed: { total: 0, stillFailed: 0, bookedAfterRetry: 0, rows: [] },
  ...over,
});

/** The value shown under a figure label of the counts row. */
const figure = (label: string) => screen.getByText(label).parentElement as HTMLElement;

describe('reconciliation section', () => {
  it('AC-S6C-16 AC-S6C-09 a case with the same code twice shows both findings and no duplicate key warning', async () => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    mockApi({ 'GET /queues/booking-reconciliation': report({ mismatches: [{ applicationId: 'abcd1234-0000', applicantName: 'Ana Reyes', status: 'Booked', findings: [
      { code: 'TERMS_MISMATCH', message: 'The loan amount differs from the offered amount.', expected: '150000.00', found: '149999.99' },
      { code: 'TERMS_MISMATCH', message: 'The loan tenor differs from the offered tenor.', expected: '24 months', found: '12 months' },
    ] }] }) });
    renderAs('loan_ops', <ReconciliationSection />);
    const link = await screen.findByRole('link', { name: /Ana Reyes/ });
    expect(within(link).getByText(/The loan amount differs from the offered amount/)).toBeInTheDocument();
    expect(within(link).getByText(/The loan tenor differs from the offered tenor/)).toBeInTheDocument();
    expect(err.mock.calls.flat().join(' ')).not.toMatch(/same key/);
    err.mockRestore();
  });

  it('AC-S6C-16 shows the Simulated label, the basis, the figures and the differences with the applicant name and a link', async () => {
    mockApi({ 'GET /queues/booking-reconciliation': report() });
    renderAs('loan_ops', <ReconciliationSection />);
    expect(await screen.findByText('Ana Reyes')).toBeInTheDocument();
    expect(screen.getByText('Simulated')).toBeInTheDocument();
    expect(screen.getByText(BASIS)).toBeInTheDocument();
    expect(figure('Checked')).toHaveTextContent('5');
    expect(figure('Consistent')).toHaveTextContent('4');
    expect(figure('With differences')).toHaveTextContent('1');
    const link = screen.getByRole('link', { name: /Ana Reyes/ });
    expect(link).toHaveAttribute('href', '/applications/abcd1234-0000?from=booking-failed');
    expect(within(link).getByText(/Ref abcd1234/)).toBeInTheDocument();
    expect(within(link).getByText(/The disbursed amount differs from the loan amount: expected .*150,000\.00, found .*149,999\.99\./)).toBeInTheDocument();
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('AC-S6C-16 the link name is its visible text, so a screen reader hears the findings (label in name)', async () => {
    mockApi({ 'GET /queues/booking-reconciliation': report() });
    renderAs('loan_ops', <ReconciliationSection />);
    const link = await screen.findByRole('link', { name: /Ana Reyes/ });
    expect(link).not.toHaveAttribute('aria-label');
    expect(link).toHaveAccessibleName(/The disbursed amount differs from the loan amount/);
  });

  it('AC-S6C-16 the heading name is the title alone and the Simulated tag sits beside it, with the as-of time', async () => {
    mockApi({ 'GET /queues/booking-reconciliation': report() });
    renderAs('loan_ops', <ReconciliationSection />);
    expect(await screen.findByRole('heading', { level: 2, name: 'Reconciliation' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Reconciliation' })).toBeInTheDocument();
    expect(await screen.findByText(/^As of /)).toBeInTheDocument();
  });

  it('AC-S6C-16 the count of cases with differences is in the problem tone only when above zero', async () => {
    mockApi({ 'GET /queues/booking-reconciliation': report() });
    renderAs('loan_ops', <ReconciliationSection />);
    await screen.findByText('Ana Reyes');
    expect(figure('With differences').querySelector('dd')?.className).toMatch(/text-danger/);
    expect(figure('Consistent').querySelector('dd')?.className).not.toMatch(/text-danger/);
  });

  it('AC-S6C-16 each difference carries a problem marker so a green Booked badge does not read as fine', async () => {
    mockApi({ 'GET /queues/booking-reconciliation': report() });
    renderAs('loan_ops', <ReconciliationSection />);
    const link = await screen.findByRole('link', { name: /Ana Reyes/ });
    expect(link.querySelector('[data-finding]')?.className).toMatch(/border-danger/);
  });

  it('AC-S6C-16 shows name, attempts, last failure reason and the outcome as a badge per failed case', async () => {
    mockApi({
      'GET /queues/booking-reconciliation': report({
        mismatches: [], consistent: 5,
        failed: {
          total: 2, stillFailed: 1, bookedAfterRetry: 1,
          rows: [
            { applicationId: 'aaaa1111-0', applicantName: 'Ben Cruz', status: 'Booked', attempts: 2, lastFailureReason: 'Core timed out', outcome: 'booked_after_retry' },
            { applicationId: 'bbbb2222-0', applicantName: 'Cara Lim', status: 'Booking failed', attempts: 1, lastFailureReason: 'Core declined', outcome: 'still_failed' },
          ],
        },
      }),
    });
    renderAs('loan_ops', <ReconciliationSection />);
    const booked = await screen.findByRole('link', { name: /Ben Cruz/ });
    expect(booked).toHaveTextContent('Booked after retry');
    expect(booked).toHaveTextContent('2 attempts');
    expect(booked).toHaveTextContent('Core timed out');
    const still = screen.getByRole('link', { name: /Cara Lim/ });
    expect(still).toHaveTextContent('Still failed');
    expect(still).toHaveTextContent('1 attempt');
    expect(still).toHaveTextContent('Core declined');
    expect(within(still).getByText('Still failed').className).toMatch(/text-danger/);
    expect(within(booked).getByText('Booked after retry').className).toMatch(/text-success/);
    expect(screen.getByText('2 cases had a failed booking: 1 booked after retry, 1 still failed')).toBeInTheDocument();
  });

  it('AC-S6C-16 says No differences found and draws no list', async () => {
    mockApi({ 'GET /queues/booking-reconciliation': report({ mismatches: [], consistent: 5 }) });
    renderAs('loan_ops', <ReconciliationSection />);
    expect(await screen.findByText('No differences found')).toBeInTheDocument();
    expect(screen.queryByRole('list')).toBeNull();
  });

  it('AC-S6C-16 shows zero counts and No differences found with no booking case', async () => {
    mockApi({ 'GET /queues/booking-reconciliation': report({ checked: 0, consistent: 0, mismatches: [] }) });
    renderAs('loan_ops', <ReconciliationSection />);
    expect(await screen.findByText('No differences found')).toBeInTheDocument();
    expect(figure('Checked')).toHaveTextContent('0');
    expect(figure('With differences')).toHaveTextContent('0');
    expect(figure('With differences').querySelector('dd')?.className).not.toMatch(/text-danger/);
    expect(screen.queryByRole('list')).toBeNull();
  });

  it('AC-S6C-16 shows the message with Try again when the report fails, and the queue still shows', async () => {
    mockApi({
      'GET /queues/booking-reconciliation': fail(500, problem(500, 'Report unavailable')),
      'GET /queues/booking-failed': [],
    });
    renderAs('loan_ops', <BookingFailedQueue />);
    expect(await screen.findByText('Report unavailable')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /try again/i })).toBeInTheDocument();
    expect(screen.getByText('No failed bookings. A booking that the core does not confirm appears here.')).toBeInTheDocument();
  });

  it('AC-S6C-16 shows the report when the queue fails', async () => {
    mockApi({
      'GET /queues/booking-failed': fail(500, problem(500, 'Queue unavailable')),
      'GET /queues/booking-reconciliation': report(),
    });
    renderAs('loan_ops', <BookingFailedQueue />);
    expect(await screen.findByText('Queue unavailable')).toBeInTheDocument();
    expect(await screen.findByText('Ana Reyes')).toBeInTheDocument();
  });

  it('AC-S6C-16 shows the section to the supervisor', async () => {
    mockApi({ 'GET /queues/booking-reconciliation': report() });
    renderAs('loan_ops_supervisor', <ReconciliationSection />);
    expect(await screen.findByRole('heading', { name: 'Reconciliation' })).toBeInTheDocument();
    expect(await screen.findByText('Ana Reyes')).toBeInTheDocument();
  });
});
