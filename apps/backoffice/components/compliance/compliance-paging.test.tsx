import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ComplianceRowDto, ConsentRecordDto } from '@whitebank/core/shared';

vi.mock('next/navigation', async () => {
  const s = await import('../../test-support');
  return { useRouter: () => s.router, usePathname: () => s.nav.pathname, useSearchParams: () => new URLSearchParams() };
});

import { ComplianceQueue } from './compliance-queue';
import { ConsentRecords } from './consent-records';
import { fail, mockApi, problem, renderAs } from '../../test-support';

beforeEach(() => {
  vi.clearAllMocks();
  window.history.replaceState(null, '', '/');
});

const make = (n: number): ComplianceRowDto[] =>
  Array.from({ length: n }, (_, i) => ({
    applicationId: `app-${i}`, applicantName: `Applicant ${i}`, amount: '150000.00', tenorMonths: 24, escalatedAt: '2026-11-28T03:00:00.000Z',
  }));
const pager = () => screen.queryByRole('navigation', { name: 'Compliance queue pages' });

describe('compliance queue paging', () => {
  it('AC-S14A-17 no rows keeps the empty state and shows no pager', async () => {
    mockApi({ 'GET /queues/compliance': [] });
    renderAs('compliance', <ComplianceQueue />);
    expect(await screen.findByText('No escalated cases.')).toBeInTheDocument();
    expect(pager()).toBeNull();
  });

  it('AC-S14A-17 one row and exactly 25 rows keep the list with only the count line', async () => {
    mockApi({ 'GET /queues/compliance': make(1) });
    const one = renderAs('compliance', <ComplianceQueue />);
    expect(await screen.findByText('Showing 1 to 1 of 1')).toBeInTheDocument();
    expect(screen.getByText('1 escalated case')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Next page' })).toBeNull();
    one.unmount();
    mockApi({ 'GET /queues/compliance': make(25) });
    renderAs('compliance', <ComplianceQueue />);
    expect(await screen.findByText('Showing 1 to 25 of 25')).toBeInTheDocument();
    expect(screen.getAllByRole('link')).toHaveLength(25);
    expect(screen.queryByRole('button', { name: 'Next page' })).toBeNull();
  });

  it('AC-S14A-17 26 rows or more shows the full pager and Next asks for the next window', async () => {
    const api = mockApi({ 'GET /queues/compliance': make(30) });
    renderAs('compliance', <ComplianceQueue />);
    expect(await screen.findByText('Showing 1 to 25 of 30')).toBeInTheDocument();
    expect(screen.getAllByRole('link')).toHaveLength(25);
    await userEvent.click(screen.getByRole('button', { name: 'Next page' }));
    expect(await screen.findByText('Showing 26 to 30 of 30')).toBeInTheDocument();
    expect(api.calls.some((c) => c.url.includes('offset=25'))).toBe(true);
    expect(screen.getAllByRole('link')).toHaveLength(5);
  });

  it('AC-S14A-19 a page past the end is corrected to the last page', async () => {
    window.history.replaceState(null, '', '/?page=9');
    mockApi({ 'GET /queues/compliance': make(30) });
    renderAs('compliance', <ComplianceQueue />);
    expect(await screen.findByText('Showing 26 to 30 of 30')).toBeInTheDocument();
    await waitFor(() => expect(window.location.search).toBe('?page=2'));
  });

  it('AC-S14A-17 an error keeps the alert with retry', async () => {
    mockApi({ 'GET /queues/compliance': fail(500, problem(500, 'The queue could not be loaded.')) });
    renderAs('compliance', <ComplianceQueue />);
    expect(await screen.findByText('The queue could not be loaded.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /try again/i })).toBeInTheDocument();
  });
});

const record = (i: number): ConsentRecordDto => ({
  applicationId: `app-${i}`, applicantName: `Applicant ${i}`, type: 'marketing', status: 'active', termsVersion: 'v3.2', channel: 'staff',
  changedAt: '2026-11-29T01:00:00.000Z', changedBy: 'Paolo Tan', reason: null,
});
const records = (n: number, from = 0) => Array.from({ length: n }, (_, i) => record(from + i));
const consentPager = () => screen.queryByRole('navigation', { name: 'Consent records pages' });

describe('consent records paging', () => {
  it('AC-S14A-17 shows the count line for one page and the full pager for more', async () => {
    mockApi({ 'GET /consent-records': { total: 2, records: records(2) } });
    const small = renderAs('compliance', <ConsentRecords />);
    expect(await screen.findByText('Showing 1 to 2 of 2')).toBeInTheDocument();
    expect(screen.getByText('2 consent records')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Next page' })).toBeNull();
    small.unmount();
    mockApi({ 'GET /consent-records': { total: 60, records: records(25) } });
    renderAs('compliance', <ConsentRecords />);
    expect(await screen.findByText('Showing 1 to 25 of 60')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Next page' })).toBeEnabled();
  });

  it('AC-S14A-17 no records keeps the empty heading and no pager', async () => {
    mockApi({ 'GET /consent-records': { total: 0, records: [] } });
    renderAs('compliance', <ConsentRecords />);
    expect(await screen.findByText('No consent records')).toBeInTheDocument();
    expect(consentPager()).toBeNull();
  });

  it('AC-S14A-19 changing a filter on page 3 returns to page 1 with the filter first in the query', async () => {
    window.history.replaceState(null, '', '/?consentPage=3');
    const api = mockApi({
      'GET /consent-records': { total: 60, records: records(10, 50) },
      'GET /consent-records?status=revoked': { total: 3, records: records(3) },
    });
    renderAs('compliance', <ConsentRecords />);
    expect(await screen.findByText('Showing 51 to 60 of 60')).toBeInTheDocument();
    expect(api.calls.some((c) => c.url.includes('offset=50'))).toBe(true);
    await userEvent.selectOptions(screen.getByLabelText('Status'), 'revoked');
    expect(await screen.findByText('Showing 1 to 3 of 3')).toBeInTheDocument();
    expect(window.location.search).not.toContain('consentPage');
    const last = api.calls[api.calls.length - 1];
    expect(last.url).toMatch(/status=revoked&limit=25&offset=0$/);
  });

  it('AC-S14A-19 the consent type and Clear filters also return to page 1', async () => {
    const api = mockApi({
      'GET /consent-records': { total: 60, records: records(25) },
      'GET /consent-records?type=marketing': { total: 60, records: records(25) },
    });
    renderAs('compliance', <ConsentRecords />);
    await screen.findByText('Showing 1 to 25 of 60');
    await userEvent.click(screen.getByRole('button', { name: 'Next page' }));
    await waitFor(() => expect(window.location.search).toContain('consentPage=2'));
    await userEvent.selectOptions(screen.getByLabelText('Consent type'), 'marketing');
    await waitFor(() => expect(window.location.search).not.toContain('consentPage'));
    expect(api.calls[api.calls.length - 1].url).toMatch(/type=marketing&limit=25&offset=0$/);
    await userEvent.click(screen.getByRole('button', { name: 'Next page' }));
    await waitFor(() => expect(window.location.search).toContain('consentPage=2'));
    await userEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
    await waitFor(() => expect(window.location.search).not.toContain('consentPage'));
  });

  it('AC-S14A-19 a page that no longer exists moves to the last page', async () => {
    window.history.replaceState(null, '', '/?consentPage=4');
    mockApi({
      'GET /consent-records?limit=25&offset=75': { total: 30, records: [] },
      'GET /consent-records?limit=25&offset=25': { total: 30, records: records(5, 25) },
    });
    renderAs('compliance', <ConsentRecords />);
    expect(await screen.findByText('Showing 26 to 30 of 30')).toBeInTheDocument();
    await waitFor(() => expect(window.location.search).toBe('?consentPage=2'));
  });

  it('AC-S14A-17 an error keeps the alert with retry', async () => {
    mockApi({ 'GET /consent-records': fail(500, problem(500, 'The records could not be loaded.')) });
    renderAs('compliance', <ConsentRecords />);
    expect(await screen.findByText('The records could not be loaded.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });
});
