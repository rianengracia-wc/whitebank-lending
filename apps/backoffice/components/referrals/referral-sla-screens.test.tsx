import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { screen } from '@testing-library/react';
import type { HolidayCalendarDto, QueueRowDto } from '@whitebank/core/shared';

vi.mock('next/navigation', async () => {
  const s = await import('../../test-support');
  return { useRouter: () => s.router, usePathname: () => s.nav.pathname, useSearchParams: () => new URLSearchParams() };
});

import { ReferralQueue } from './referral-queue';
import { ReferralReview } from '../case/referral-review';
import { application, approvedDecision, fail, mockApi, problem, renderAs } from '../../test-support';

const calendar: HolidayCalendarDto = {
  version: 1, timeZone: 'Asia/Manila', simulated: true,
  holidays: [{ date: '2026-11-30', name: 'Bonifacio Day', kind: 'regular' }],
};
const referredAt = '2026-11-27T17:00:00+08:00';
const NOT_COUNTED = 'Not counted: Sat 28 Nov, Sun 29 Nov, Mon 30 Nov (Bonifacio Day)';

// Only Date is faked: timers and promises run for real, so the queries resolve.
const readAt = (iso: string) => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(iso));
};
beforeEach(() => vi.clearAllMocks());
afterEach(() => vi.useRealTimers());

const referred = application({
  status: 'Referred',
  referral: { primaryTrigger: 'RF_THIN_FILE', referredAt, triggers: [{ code: 'RF_THIN_FILE', staffText: 'Thin file', borrowerText: '' }] },
});
const decision = { ...approvedDecision, outcome: 'refer' as const };
const row: QueueRowDto = {
  applicationId: 'app-1', applicantName: 'Maria Santos', amount: '200000.00', tenorMonths: 36, status: 'Referred',
  primaryTrigger: 'RF_THIN_FILE', referredAt, recommendation: null, override: false, headroom: null,
};
const routes = (extra: object = {}) => ({ 'GET /override-reasons': [], 'GET /queues/referral': [row], ...extra });
const openCase = () => renderAs('loan_officer', <ReferralReview application={referred} decision={decision} />);

describe('referral timer in business time', () => {
  it('AC-HOL-10 the case timer shows 16 h, the due time, the days not counted and the simulated label, not days ago', async () => {
    readAt('2026-12-01T09:00:00+08:00');
    mockApi(routes({ 'GET /holiday-calendar': calendar }));
    openCase();
    expect(await screen.findByText(/Target: 1 business day; 16 h of business time since referral/)).toBeInTheDocument();
    expect(screen.getByText('Due Tue 1 Dec, 17:00')).toBeInTheDocument();
    expect(screen.getByText(NOT_COUNTED)).toBeInTheDocument();
    expect(screen.getByText('Simulated calendar')).toBeInTheDocument();
    expect(screen.queryByText(/days ago/)).toBeNull();
    expect(screen.queryByText(/due time has passed/)).toBeNull();
  });

  it('AC-HOL-12 the queue row shows the same business elapsed time and the one business day target', async () => {
    readAt('2026-12-01T09:00:00+08:00');
    mockApi(routes({ 'GET /holiday-calendar': calendar }));
    renderAs('loan_officer', <ReferralQueue />);
    expect(await screen.findByText(/16 h of business time since referral/)).toBeInTheDocument();
    expect(screen.getByText(/target 1 business day/)).toBeInTheDocument();
    expect(screen.getByText('Due Tue 1 Dec, 17:00')).toBeInTheDocument(); // the queue leads with the due time (critique P1)
    expect(screen.queryByText(/days ago/)).toBeNull();
  });

  it('AC-HOL-11 past the due time the timer says so in words, with no alert, a usable action and an unchanged status', async () => {
    readAt('2026-12-02T09:00:00+08:00');
    mockApi(routes({ 'GET /holiday-calendar': calendar }));
    openCase();
    expect(await screen.findByText('The due time has passed.')).toBeInTheDocument();
    expect(screen.getByText(/1 business day 16 h of business time since referral/)).toBeInTheDocument();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.getByRole('button', { name: 'Send recommendation' })).toBeEnabled();
    expect(referred.status).toBe('Referred');
  });

  it('AC-HOL-13 when the calendar request fails the case and the queue show the clock text, with no alert', async () => {
    readAt('2026-12-01T09:00:00+08:00');
    const api = mockApi(routes({ 'GET /holiday-calendar': fail(500, problem(500, 'Calendar unavailable')) }));
    const { unmount } = openCase();
    expect(await screen.findByText(/Target: 1 business day; referred 3 days ago/)).toBeInTheDocument();
    expect(screen.queryByText('Simulated calendar')).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.getByRole('button', { name: 'Send recommendation' })).toBeEnabled();
    unmount();
    renderAs('loan_officer', <ReferralQueue />);
    expect(await screen.findByText(/referred 3 days ago/)).toBeInTheDocument();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(api.sent('GET /holiday-calendar').length).toBeGreaterThan(0);
  });

  it('AC-HOL-13 an unmocked calendar route (404) also falls back to the clock text', async () => {
    readAt('2026-12-01T09:00:00+08:00');
    mockApi(routes());
    renderAs('loan_officer', <ReferralQueue />);
    expect(await screen.findByText(/referred 3 days ago/)).toBeInTheDocument();
    expect(screen.queryByRole('alert')).toBeNull();
  });
});
