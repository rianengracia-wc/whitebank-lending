import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen } from '@testing-library/react';
import type { QueueRowDto } from '@whitebank/core/shared';

vi.mock('next/navigation', async () => {
  const s = await import('./test-support');
  return { useRouter: () => s.router, usePathname: () => s.nav.pathname, useSearchParams: () => new URLSearchParams() };
});

import { RaisedTriggers } from './components/case-evidence';
import { ReferralQueue } from './components/referral-queue';
import { ReferralReview } from './components/referral-review';
import { application, approvedDecision, mockApi, renderAs } from './test-support';

beforeEach(() => vi.clearAllMocks());

const staffText = 'The income stated on the payslip differs from the declared income by more than 10%, so the application is referred';
const raised = { code: 'RF_INCOME_MISMATCH', staffText, borrowerText: '' };
const referredAt = new Date(Date.now() - 3_600_000).toISOString();

describe('income mismatch on the staff screens (AC-S5B-17)', () => {
  it('AC-S5B-17 the referral queue names the trigger in words, not as a bare code', async () => {
    const row: QueueRowDto = {
      applicationId: 'app-1', applicantName: 'Maria Santos', amount: '150000.00', tenorMonths: 24, status: 'Referred',
      primaryTrigger: 'RF_INCOME_MISMATCH', referredAt, recommendation: null, override: false, headroom: null,
    };
    mockApi({ 'GET /queues/referral': [row] });
    renderAs('loan_officer', <ReferralQueue />);
    expect(await screen.findByRole('link', { name: /Maria Santos, Income does not match the payslip/ })).toBeInTheDocument();
    expect(screen.queryByText('RF_INCOME_MISMATCH')).not.toBeInTheDocument();
  });

  it('AC-S5B-17 the case line under the header names the income mismatch when it is the primary trigger', () => {
    mockApi({ 'GET /override-reasons': [] });
    const a = application({ status: 'Referred', referral: { primaryTrigger: 'RF_INCOME_MISMATCH', referredAt, triggers: [raised] } });
    renderAs('loan_officer', <ReferralReview application={a} decision={{ ...approvedDecision, outcome: 'refer' as const }} />);
    expect(screen.getByText(/Referred because the income does not match the payslip/)).toBeInTheDocument();
  });

  it('AC-S5B-17 the decision area lists the raised trigger with its staff text, labelled as raised from a document check', () => {
    renderAs('loan_officer', <RaisedTriggers decision={{ ...approvedDecision, raisedTriggers: [raised] }} />);
    expect(screen.getByText('RF_INCOME_MISMATCH')).toBeInTheDocument();
    expect(screen.getByText(staffText)).toBeInTheDocument();
    expect(screen.getByText(/Raised from a document check \(simulated\)/)).toBeInTheDocument();
  });

  it('AC-S5B-17 nothing is shown when no trigger was raised', () => {
    const { container } = renderAs('loan_officer', <RaisedTriggers decision={approvedDecision} />);
    expect(container).toBeEmptyDOMElement();
  });
});
