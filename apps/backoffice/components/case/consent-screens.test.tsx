import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ConsentRecordsDto, ConsentViewDto, ConsentsDto, Role } from '@whitebank/core/shared';

vi.mock('next/navigation', async () => {
  const s = await import('../../test-support');
  return { useRouter: () => s.router, usePathname: () => s.nav.pathname, useSearchParams: () => new URLSearchParams() };
});

import { CaseView } from './case-view';
import { ConsentRecords } from '../compliance/consent-records';
import { ROLES } from '@whitebank/core/shared';
import { application, approvedDecision, fail, history, mockApi, problem, renderAs } from '../../test-support';
import { navItemsFor } from '../../lib/shared/nav';

beforeEach(() => vi.clearAllMocks());

const at = '2026-11-29T01:00:00.000Z';
const consent = (over: Partial<ConsentViewDto>): ConsentViewDto => ({
  type: 'credit_check', status: 'active', revocable: true, availableAction: 'revoke', termsVersion: 'v3.2', text: 'SIMULATED SAMPLE TEXT. Credit check wording.',
  simulated: true, channel: 'staff', changedAt: at,
  trail: [{ action: 'granted', termsVersion: 'v3.2', channel: 'staff', actorName: 'Paolo Tan', at, reason: null }], ...over,
});
const fresh: ConsentsDto = {
  blocks: [],
  blockedBy: [],
  consents: [
    consent({}),
    consent({ type: 'data_processing', text: 'SIMULATED SAMPLE TEXT. Data processing wording.' }),
    consent({ type: 'terms', revocable: false, availableAction: null, text: 'SIMULATED SAMPLE TEXT. Terms wording.' }),
    consent({ type: 'marketing', status: 'not_given', availableAction: 'grant', termsVersion: null, text: null, simulated: false, channel: null, changedAt: null, trail: [] }),
    consent({ type: 'data_sharing', status: 'not_given', availableAction: 'grant', termsVersion: null, text: null, simulated: false, channel: null, changedAt: null, trail: [] }),
  ],
};
const revokedCredit: ConsentsDto = {
  blocks: ['recommend', 'approve_referral', 'accept_offer', 'prepare_booking', 'approve_booking', 'retry_booking'],
  blockedBy: ['credit_check'],
  consents: [
    consent({
      status: 'revoked', availableAction: 'grant',
      trail: [
        { action: 'granted', termsVersion: 'v3.2', channel: 'staff', actorName: 'Paolo Tan', at, reason: null },
        { action: 'revoked', termsVersion: 'v3.2', channel: 'staff', actorName: 'Paolo Tan', at: '2026-11-29T02:00:00.000Z', reason: 'borrower withdrew at branch' },
      ],
    }),
    ...fresh.consents.slice(1),
  ],
};
const routes = (consents: ConsentsDto) => ({
  'GET /applications/app-1': application(),
  'GET /applications/app-1/history': history,
  'GET /applications/app-1/decision': approvedDecision,
  'GET /applications/app-1/consents': consents,
});

describe('consents on the case view', () => {
  it('AC-S10B-23 a loan officer sees Revoke on credit check and data processing, Grant on marketing and data sharing, and nothing on terms', async () => {
    mockApi(routes(fresh));
    renderAs('loan_officer', <CaseView id="app-1" />);
    await screen.findByText('Marketing');
    expect(screen.getAllByRole('button', { name: 'Revoke' })).toHaveLength(2);
    expect(screen.getAllByRole('button', { name: 'Grant' })).toHaveLength(2);
    const terms = screen.getByText('Terms').closest('li')!;
    expect(within(terms).queryByRole('button')).toBeNull();
    expect(screen.getAllByText('Not given').length).toBeGreaterThan(0);
  });

  it.each(['approver', 'loan_ops', 'loan_ops_supervisor', 'compliance'] as Role[])('AC-S10B-23 %s sees the consents but no Grant or Revoke', async (role) => {
    mockApi(routes(fresh));
    renderAs(role, <CaseView id="app-1" />);
    await screen.findByText('Marketing');
    expect(screen.queryByRole('button', { name: 'Revoke' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Grant' })).toBeNull();
  });

  it('AC-S10B-23 revoking asks for a reason and a confirmation; an empty reason is not submitted', async () => {
    const api = mockApi({ ...routes(fresh), 'POST /applications/app-1/consents/credit_check/revoke': revokedCredit });
    renderAs('loan_officer', <CaseView id="app-1" />);
    await screen.findByText('Marketing');
    await userEvent.click(screen.getAllByRole('button', { name: 'Revoke' })[0]);
    const dialog = await screen.findByRole('alertdialog');
    const confirm = within(dialog).getByRole('button', { name: 'Revoke' });
    expect(confirm).toBeDisabled();
    expect(within(dialog).getByText(/Give a reason of 3 to 500 characters\./)).toBeInTheDocument();
    await userEvent.click(confirm);
    expect(api.sent('POST /applications/app-1/consents/credit_check/revoke')).toHaveLength(0);
    await userEvent.type(within(dialog).getByLabelText('Reason (required)'), 'borrower withdrew at branch');
    expect(confirm).toBeEnabled();
    await userEvent.click(confirm);
    await waitFor(() => expect(api.sent('POST /applications/app-1/consents/credit_check/revoke')).toHaveLength(1));
    expect(JSON.parse(String(api.sent('POST /applications/app-1/consents/credit_check/revoke')[0].init?.body))).toEqual({ reason: 'borrower withdrew at branch' });
  });

  it('AC-S10B-23 the revoke dialog says what the revocation will block, and does not say it cannot be undone', async () => {
    mockApi(routes(fresh));
    renderAs('loan_officer', <CaseView id="app-1" />);
    await screen.findByText('Marketing');
    await userEvent.click(screen.getAllByRole('button', { name: 'Revoke' })[0]);
    const dialog = await screen.findByRole('alertdialog');
    expect(within(dialog).getByText(/these actions are blocked on this case: .*retry a booking/)).toBeInTheDocument();
    expect(within(dialog).queryByText(/cannot be undone/)).toBeNull();
    expect(within(dialog).getByText(/stays in the history. You can grant the consent again./)).toBeInTheDocument();
  });

  it('AC-S10B-25 the F1 consent summary shows while nothing changed and is dropped once a consent is revoked', async () => {
    const f1 = ['credit_check', 'data_processing', 'terms'].map((type) => ({ type: type as 'terms', grantedAt: at, termsVersion: 'v3.2', channel: 'staff' }));
    mockApi({ ...routes(fresh), 'GET /applications/app-1': application({ consents: f1 }) });
    const first = renderAs('loan_officer', <CaseView id="app-1" />);
    await screen.findByText('Marketing');
    expect(document.body.textContent).toContain('✓');
    first.unmount();
    mockApi({ ...routes(revokedCredit), 'GET /applications/app-1': application({ consents: f1 }) });
    renderAs('loan_officer', <CaseView id="app-1" />);
    await screen.findByText(/These actions are blocked/);
    expect(document.body.textContent).not.toContain('✓');
  });

  it('AC-S10B-24 a revoked consent shows who, when and why, and a notice naming the blocked actions', async () => {
    mockApi(routes(revokedCredit));
    renderAs('loan_officer', <CaseView id="app-1" />);
    const notice = await screen.findByText(/The credit check consent is revoked\. These actions are blocked/);
    for (const w of ['recommend', 'approve a referral', 'accept the offer', 'prepare a booking', 'approve a booking', 'retry a booking']) expect(notice.textContent).toContain(w);
    const row = screen.getByText('Credit check').closest('li')!;
    expect(within(row).getByText('Revoked')).toBeInTheDocument();
    expect(within(row).getByRole('button', { name: 'Grant' })).toBeInTheDocument();
    expect(within(row).getByText(/Revoked by Paolo Tan, .*Reason: borrower withdrew at branch/)).toBeInTheDocument();
  });

  it('AC-S10B-24 granting again clears the notice', async () => {
    let state = revokedCredit;
    mockApi({ ...routes(revokedCredit), 'GET /applications/app-1/consents': () => state, 'POST /applications/app-1/consents/credit_check/grant': () => (state = fresh) });
    renderAs('loan_officer', <CaseView id="app-1" />);
    await screen.findByText(/These actions are blocked/);
    const row = screen.getByText('Credit check').closest('li')!;
    await userEvent.click(within(row).getByRole('button', { name: 'Grant' }));
    await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Grant' }));
    await waitFor(() => expect(screen.queryByText(/These actions are blocked/)).toBeNull());
  });

  it('AC-S10B-24 an API refusal is shown as its detail and the page keeps working', async () => {
    mockApi({ ...routes(fresh), 'POST /applications/app-1/consents/credit_check/revoke': fail(409, problem(409, 'This case is under Compliance review and is read-only.')) });
    renderAs('loan_officer', <CaseView id="app-1" />);
    await screen.findByText('Marketing');
    await userEvent.click(screen.getAllByRole('button', { name: 'Revoke' })[0]);
    const dialog = await screen.findByRole('alertdialog');
    await userEvent.type(within(dialog).getByLabelText('Reason (required)'), 'borrower withdrew at branch');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Revoke' }));
    expect(await screen.findByText('This case is under Compliance review and is read-only.')).toBeInTheDocument();
    expect(screen.getByText('Marketing')).toBeInTheDocument();
  });

  it('AC-S10B-25 the F1 consent summary stays, and a text shows on request with its simulated label', async () => {
    mockApi(routes(fresh));
    renderAs('loan_officer', <CaseView id="app-1" />);
    await screen.findByText('Marketing');
    expect(screen.getByRole('heading', { name: 'Consent' })).toBeInTheDocument();
    expect(screen.queryByText(/blocked until it is granted again/)).toBeNull();
    expect(screen.getAllByText('Simulated sample text').length).toBeGreaterThan(0);
  });

  it('AC-S10B-24 a consents load failure is a quiet message, not an alert, and the case stays usable', async () => {
    mockApi({ ...routes(fresh), 'GET /applications/app-1/consents': fail(500, problem(500, 'Try later.')) });
    renderAs('loan_officer', <CaseView id="app-1" />);
    expect(await screen.findByText(/The consent details could not be loaded\./)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Reload consents' })).toBeInTheDocument();
    expect(screen.queryByRole('alert')).toBeNull();
  });
});

const records: ConsentRecordsDto = {
  total: 2,
  records: [
    { applicationId: 'app-1', applicantName: 'Maria Santos', type: 'data_processing', status: 'revoked', termsVersion: 'v3.2', channel: 'staff', changedAt: '2026-11-29T02:00:00.000Z', changedBy: 'Paolo Tan', reason: 'borrower withdrew at branch' },
    { applicationId: 'app-2', applicantName: 'Joel Reyes', type: 'marketing', status: 'active', termsVersion: 'v3.2', channel: 'staff', changedAt: at, changedBy: 'Paolo Tan', reason: null },
  ],
};

describe('consent records for Compliance', () => {
  it('AC-S10B-29 lists records with applicant, type, status, version and the reason of a revocation', async () => {
    mockApi({ 'GET /consent-records': records });
    renderAs('compliance', <ConsentRecords />);
    expect(await screen.findByText('Maria Santos')).toBeInTheDocument();
    expect(screen.getByText('Joel Reyes')).toBeInTheDocument();
    expect(screen.getByText('2 consent records')).toBeInTheDocument();
    // The desktop column headers (hidden on a phone, where each row stacks).
    for (const h of ['Applicant', 'Consent', 'Last change']) expect(screen.getAllByText(h).length).toBeGreaterThan(0);
    expect(screen.getByText(/Reason: borrower withdrew at branch/)).toBeInTheDocument();
    expect(within(screen.getByText('Maria Santos').closest('li')!).getByText('Revoked')).toBeInTheDocument();
  });

  it('AC-S10B-29 filtering by status asks the API with that filter', async () => {
    const api = mockApi({ 'GET /consent-records': records, 'GET /consent-records?status=revoked': { total: 1, records: [records.records[0]] } });
    renderAs('compliance', <ConsentRecords />);
    await screen.findByText('Joel Reyes');
    await userEvent.selectOptions(screen.getByLabelText('Status'), 'revoked');
    await waitFor(() => expect(screen.queryByText('Joel Reyes')).toBeNull());
    expect(api.sent('GET /consent-records?status=revoked')).toHaveLength(1);
    expect(screen.getByText('1 consent record')).toBeInTheDocument();
  });

  it('AC-S10B-29 filtering by consent type asks the API with that filter', async () => {
    const api = mockApi({ 'GET /consent-records': records, 'GET /consent-records?type=marketing': { total: 1, records: [records.records[1]] } });
    renderAs('compliance', <ConsentRecords />);
    await screen.findByText('Maria Santos');
    await userEvent.selectOptions(screen.getByLabelText('Consent type'), 'marketing');
    await waitFor(() => expect(screen.queryByText('Maria Santos')).toBeNull());
    expect(api.sent('GET /consent-records?type=marketing')).toHaveLength(1);
    expect(screen.getByText('Joel Reyes')).toBeInTheDocument();
  });

  it('AC-S10B-29 Clear filters appears only while a filter is set and brings the whole list back', async () => {
    mockApi({ 'GET /consent-records': records, 'GET /consent-records?status=revoked': { total: 1, records: [records.records[0]] } });
    renderAs('compliance', <ConsentRecords />);
    await screen.findByText('Joel Reyes');
    expect(screen.queryByRole('button', { name: 'Clear filters' })).toBeNull();
    await userEvent.selectOptions(screen.getByLabelText('Status'), 'revoked');
    await waitFor(() => expect(screen.queryByText('Joel Reyes')).toBeNull());
    await userEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(await screen.findByText('Joel Reyes')).toBeInTheDocument();
    expect(screen.getByLabelText('Status')).toHaveValue('');
    expect(screen.queryByRole('button', { name: 'Clear filters' })).toBeNull();
  });

  it('AC-S10B-29 shows an empty state and an API error as a message', async () => {
    mockApi({ 'GET /consent-records': { total: 0, records: [] } });
    const { unmount } = renderAs('compliance', <ConsentRecords />);
    expect(await screen.findByText('No consent records')).toBeInTheDocument();
    unmount();
    mockApi({ 'GET /consent-records': fail(500, problem(500, 'The records could not be loaded.')) });
    renderAs('compliance', <ConsentRecords />);
    expect(await screen.findByText('The records could not be loaded.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });

  it('AC-S10B-29 the Compliance navigation keeps its single entry and no other role is offered the list', () => {
    expect(navItemsFor('compliance').map((i) => i.href)).toEqual(['/compliance']);
    for (const role of ROLES.filter((r) => r !== 'compliance')) {
      expect(navItemsFor(role).map((i) => i.href)).not.toContain('/compliance');
    }
  });
});
