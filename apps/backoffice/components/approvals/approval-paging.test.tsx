import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { QueueRowDto } from '@whitebank/core/shared';

vi.mock('next/navigation', async () => {
  const s = await import('../../test-support');
  return { useRouter: () => s.router, usePathname: () => s.nav.pathname, useSearchParams: () => new URLSearchParams() };
});

import { ApprovalQueue } from './approval-queue';
import { fail, mockApi, problem, renderAs } from '../../test-support';

beforeEach(() => {
  vi.clearAllMocks();
  window.history.replaceState(null, '', '/');
});

const make = (n: number): QueueRowDto[] =>
  Array.from({ length: n }, (_, i) => ({
    applicationId: `app-${i}`, applicantName: `Applicant ${i}`, amount: '200000.00', tenorMonths: 36, status: 'Recommended',
    primaryTrigger: 'RF_THIN_FILE', referredAt: new Date().toISOString(), recommendation: null, override: false, headroom: '100.00',
  }));
const pager = () => screen.queryByRole('navigation', { name: 'Approval queue pages' });

describe('approval queue paging', () => {
  it('AC-S14A-17 no rows keeps the empty state and shows no pager', async () => {
    mockApi({ 'GET /queues/approval': [] });
    renderAs('approver', <ApprovalQueue />);
    expect(await screen.findByText('No recommendations are waiting for you.')).toBeInTheDocument();
    expect(pager()).toBeNull();
  });

  it('AC-S14A-17 one row and exactly 25 rows keep the list with only the count line', async () => {
    mockApi({ 'GET /queues/approval': make(1) });
    const one = renderAs('approver', <ApprovalQueue />);
    expect(await screen.findByText('Showing 1 to 1 of 1')).toBeInTheDocument();
    expect(screen.getByText('1 case')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Next page' })).toBeNull();
    one.unmount();
    mockApi({ 'GET /queues/approval': make(25) });
    renderAs('approver', <ApprovalQueue />);
    expect(await screen.findByText('Showing 1 to 25 of 25')).toBeInTheDocument();
    expect(screen.getAllByRole('link')).toHaveLength(25);
    expect(screen.queryByRole('button', { name: 'Next page' })).toBeNull();
  });

  it('AC-S14A-17 26 rows or more shows the full pager and Next asks for the next window', async () => {
    const api = mockApi({ 'GET /queues/approval': make(30) });
    renderAs('approver', <ApprovalQueue />);
    expect(await screen.findByText('Showing 1 to 25 of 30')).toBeInTheDocument();
    expect(screen.getAllByRole('link')).toHaveLength(25);
    await userEvent.click(screen.getByRole('button', { name: 'Next page' }));
    expect(await screen.findByText('Showing 26 to 30 of 30')).toBeInTheDocument();
    expect(api.calls.some((c) => c.url.includes('offset=25'))).toBe(true);
    expect(screen.getAllByRole('link')).toHaveLength(5);
  });

  it('AC-S14A-19 a page past the end is corrected to the last page', async () => {
    window.history.replaceState(null, '', '/?page=9');
    mockApi({ 'GET /queues/approval': make(30) });
    renderAs('approver', <ApprovalQueue />);
    expect(await screen.findByText('Showing 26 to 30 of 30')).toBeInTheDocument();
    await waitFor(() => expect(window.location.search).toBe('?page=2'));
  });

  it('AC-S14A-17 an error keeps the alert with retry', async () => {
    mockApi({ 'GET /queues/approval': fail(500, problem(500, 'The queue could not be loaded.')) });
    renderAs('approver', <ApprovalQueue />);
    expect(await screen.findByText('The queue could not be loaded.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /try again/i })).toBeInTheDocument();
  });
});
