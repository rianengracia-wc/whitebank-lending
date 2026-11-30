import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import { ROLES, type ComplianceDetailDto, type ComplianceRowDto } from '@whitebank/core/shared';

vi.mock('next/navigation', async () => {
  const s = await import('../../test-support');
  return { useRouter: () => s.router, usePathname: () => s.nav.pathname, useSearchParams: () => new URLSearchParams() };
});

import { CaseActions } from '../shared/case-actions';
import { ComplianceCase } from './compliance-case';
import { ComplianceQueue } from '../compliance/compliance-queue';
import { READ_ONLY_BANNER } from '../../lib/compliance/compliance-model';
import { application, fail, mockApi, problem, renderAs } from '../../test-support';

beforeEach(() => vi.clearAllMocks());

const row = (over: Partial<ComplianceRowDto> = {}): ComplianceRowDto => ({
  applicationId: 'app-1', applicantName: 'Maria Santos', amount: '150000.00', tenorMonths: 24, escalatedAt: '2026-11-28T03:00:00.000Z', ...over,
});
const detail: ComplianceDetailDto = {
  applicationId: 'app-1', applicantName: 'Maria Santos', escalatedAt: '2026-11-28T03:00:00.000Z', reasonCode: 'KO_SANCTIONS',
  staffText: 'Possible sanctions match', screening: { result: 'potential_match', raw: { listId: 'SIM-77' } }, simulated: true,
};
const readOnly = application({ status: 'Declined', readOnly: true });

describe('compliance queue', () => {
  it('AC-S3-33 lists escalated cases as links with applicant and amount in the name', async () => {
    mockApi({ 'GET /queues/compliance': [row(), row({ applicationId: 'app-2', applicantName: 'Joel Cruz' })] });
    renderAs('compliance', <ComplianceQueue />);
    const link = await screen.findByRole('link', { name: /Maria Santos, .*150,000\.00 over 24 months/ });
    expect(link).toHaveAttribute('href', '/applications/app-1?from=compliance');
    expect(screen.getByText('2 escalated cases')).toBeInTheDocument();
    expect(screen.getAllByText('Declined')).toHaveLength(2);
    expect(screen.getAllByText('Escalated to Compliance').length).toBeGreaterThan(0);
  });

  it('AC-S3-33 shows the empty state', async () => {
    mockApi({ 'GET /queues/compliance': [] });
    renderAs('compliance', <ComplianceQueue />);
    expect(await screen.findByText('No escalated cases.')).toBeInTheDocument();
  });

  it('AC-S3-33 shows the problem with Try again on an error', async () => {
    mockApi({ 'GET /queues/compliance': fail(500, problem(500, 'The queue could not be loaded.')) });
    renderAs('compliance', <ComplianceQueue />);
    expect(await screen.findByText('The queue could not be loaded.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });
});

describe('read-only case', () => {
  it('AC-S3-19 Compliance sees the banner and the sanctions detail with the raw response in a disclosure', async () => {
    mockApi({ 'GET /applications/app-1/compliance': detail });
    renderAs('compliance', <ComplianceCase application={readOnly} />);
    expect(screen.getByText(READ_ONLY_BANNER)).toHaveAttribute('role', 'status');
    expect(screen.queryByRole('alert')).toBeNull();
    expect(await screen.findByText('Sanctions detail')).toBeInTheDocument();
    expect(await screen.findByText('KO_SANCTIONS')).toBeInTheDocument();
    expect(screen.getByText('Possible sanctions match')).toBeInTheDocument();
    expect(screen.getByText('potential_match')).toBeInTheDocument();
    expect(screen.getByText(/SIM-77/).closest('details')).not.toBeNull();
  });

  it('AC-S3-19 a failed detail shows the problem with Try again', async () => {
    mockApi({ 'GET /applications/app-1/compliance': fail(500, problem(500, 'Detail unavailable.')) });
    renderAs('compliance', <ComplianceCase application={readOnly} />);
    expect(await screen.findByText('Detail unavailable.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
    expect(screen.getByText(READ_ONLY_BANNER)).toHaveAttribute('role', 'status');
  });

  it('AC-S3-19 a loan officer sees only the banner: no sanctions wording and no compliance call', async () => {
    const api = mockApi({});
    const { container } = renderAs('loan_officer', <ComplianceCase application={readOnly} />);
    expect(screen.getByText(READ_ONLY_BANNER)).toHaveAttribute('role', 'status');
    await new Promise((r) => setTimeout(r, 20));
    const everything = (container.textContent ?? '') + [...container.querySelectorAll('[aria-label],[title]')].map((e) => e.getAttribute('aria-label') + (e.getAttribute('title') ?? '')).join(' ');
    expect(everything).not.toMatch(/sanction|screening|watchlist|KO_SANCTIONS/i);
    expect(api.calls).toHaveLength(0);
  });

  it('AC-S3-18 a case that is not read-only renders nothing', () => {
    const { container } = renderAs('compliance', <ComplianceCase application={application()} />);
    expect(container).toBeEmptyDOMElement();
  });

  it.each(ROLES)('AC-S3-18 %s gets no action button on a read-only case', async (role) => {
    mockApi({});
    renderAs(role, <CaseActions application={{ ...readOnly, status: 'Approved' }} />);
    await waitFor(() => expect(screen.queryByRole('button')).toBeNull());
  });
});
