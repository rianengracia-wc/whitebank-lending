import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { RuleSetDetailDto, RuleSetVersionDto } from '@whitebank/core/shared';

vi.mock('next/navigation', async () => {
  const s = await import('./test-support');
  return { useRouter: () => s.router, usePathname: () => s.nav.pathname, useSearchParams: () => new URLSearchParams() };
});

import { RuleSetsScreen } from './components/rulesets-screen';
import { USERS, fail, mockApi, problem, renderAs } from './test-support';

beforeEach(() => vi.clearAllMocks());

const RINA = '1c000000-0000-4000-8000-000000000002';
const version = (over: Partial<RuleSetVersionDto>): RuleSetVersionDto => ({
  id: 'r1', version: 'v1', status: 'published', basedOnVersion: null, draftedBy: null, draftedByName: null, approvedBy: null, approvedByName: null,
  publishedAt: '2026-11-29T01:00:00.000Z', rejectionReason: null, createdAt: '2026-11-29T00:00:00.000Z',
  bands: { approveMin: 700, referMin: 600, maxAutoAmount: '150000.00' }, authorityLimits: { [RINA]: '1000000.00' }, ...over,
});
const own = version({ id: 'r3', version: 'v3', status: 'draft', basedOnVersion: 'v2', draftedBy: USERS.credit_risk_manager.id, draftedByName: 'Celia Ortiz', publishedAt: null });
const others = version({ id: 'r4', version: 'v4', status: 'in_review', basedOnVersion: 'v2', draftedBy: 'someone-else', draftedByName: 'Leo Santiago', publishedAt: null });
const ownReview = version({ id: 'r5', version: 'v5', status: 'in_review', draftedBy: USERS.credit_risk_manager.id, draftedByName: 'Celia Ortiz', publishedAt: null });
const published = version({ id: 'r2', version: 'v2', approvedByName: 'Leo Santiago' });
const archived = version({ id: 'r0', version: 'v1', status: 'archived' });
const detail = (v: RuleSetVersionDto): RuleSetDetailDto => ({
  ...v,
  diff: [{ field: 'bands.maxAutoAmount', from: '150000.00', to: '100000.00' }],
  note: 'Changes apply to new applications only; applications already in flight keep the version they started on.',
});
const row = (v: string) => screen.getByRole('heading', { name: v }).closest('li') as HTMLElement;

describe('rule-set screen', () => {
  it('AC-S9A-17 each version shows its badge and only the actions that fit the signed-in user', async () => {
    mockApi({ 'GET /rulesets': [own, others, ownReview, published, archived] });
    renderAs('credit_risk_manager', <RuleSetsScreen />);
    await screen.findByRole('heading', { name: 'v3' });
    expect(within(row('v3')).getByText('Draft')).toBeInTheDocument();
    expect(within(row('v3')).getByRole('button', { name: 'Submit for review v3' })).toBeInTheDocument();
    expect(within(row('v4')).getByText('In review')).toBeInTheDocument();
    expect(within(row('v4')).getByRole('button', { name: 'Approve and publish v4' })).toBeInTheDocument();
    expect(within(row('v4')).getByRole('button', { name: 'Reject v4' })).toBeInTheDocument();
    expect(within(row('v5')).queryByRole('button', { name: /Approve|Reject|Submit/ })).toBeNull();
    expect(within(row('v2')).getByText('Published')).toBeInTheDocument();
    expect(within(row('v2')).queryByRole('button', { name: /Approve|Reject|Submit|Roll/ })).toBeNull();
    expect(within(row('v2')).getByText(/approved by Leo Santiago/)).toBeInTheDocument();
    expect(within(row('v1')).getByText('Archived')).toBeInTheDocument();
    expect(within(row('v1')).getByRole('button', { name: 'Roll back to this v1' })).toBeInTheDocument();
    expect(screen.getByText(/Changes apply to new applications only/)).toBeInTheDocument();
  });

  it('AC-S9A-17 the diff against the Published version is shown with money formatted, and the note', async () => {
    mockApi({ 'GET /rulesets': [own], 'GET /rulesets/r3': detail(own) });
    renderAs('credit_risk_manager', <RuleSetsScreen />);
    await userEvent.click(await screen.findByRole('button', { name: 'Show details of v3' }));
    expect(await screen.findByText('Largest automatic approval', { selector: 'span' })).toBeInTheDocument();
    expect(screen.getByText(/PHP 150,000\.00/)).toBeInTheDocument();
    expect(screen.getByText(/PHP 100,000\.00/)).toBeInTheDocument();
    expect(screen.getByRole('form', { name: 'Edit v3' })).toBeInTheDocument();
  });

  it('AC-S9A-17 the maker edits and saves; an invalid value disables Save before any request', async () => {
    const api = mockApi({ 'GET /rulesets': [own], 'GET /rulesets/r3': detail(own), 'PUT /rulesets/r3': own });
    renderAs('credit_risk_manager', <RuleSetsScreen />);
    await userEvent.click(await screen.findByRole('button', { name: 'Show details of v3' }));
    const approve = await screen.findByLabelText('Approve from score');
    await userEvent.clear(approve);
    await userEvent.type(approve, '590');
    expect(screen.getByRole('button', { name: 'Save draft' })).toBeDisabled();
    expect(screen.getByText('must not be below the refer minimum')).toBeInTheDocument();
    await userEvent.clear(approve);
    await userEvent.type(approve, '710');
    await userEvent.click(screen.getByRole('button', { name: 'Save draft' }));
    await waitFor(() => expect(api.sent('PUT /rulesets/r3')).toHaveLength(1));
    expect(JSON.parse(String(api.sent('PUT /rulesets/r3')[0].init?.body))).toEqual({
      bands: { approveMin: 710, referMin: 600, maxAutoAmount: '150000.00' },
      authorityLimits: { [RINA]: '1000000.00' },
    });
  });

  it('AC-S9A-17 a checker rejects only with a reason', async () => {
    const api = mockApi({ 'GET /rulesets': [others], 'POST /rulesets/r4/reject': version({ ...others, status: 'draft' }) });
    renderAs('tenant_admin', <RuleSetsScreen />);
    await userEvent.click(await screen.findByRole('button', { name: 'Reject v4' }));
    const confirm = screen.getByRole('button', { name: 'Reject' });
    expect(confirm).toBeDisabled();
    await userEvent.type(screen.getByLabelText('Reason (required)'), 'limit too high');
    await userEvent.click(confirm);
    await waitFor(() => expect(api.sent('POST /rulesets/r4/reject')).toHaveLength(1));
    expect(JSON.parse(String(api.sent('POST /rulesets/r4/reject')[0].init?.body))).toEqual({ reason: 'limit too high' });
  });

  it('AC-S9A-17 an API refusal is shown as a readable message', async () => {
    mockApi({ 'GET /rulesets': [others], 'POST /rulesets/r4/approve': fail(403, problem(403, 'The maker cannot approve their own version. Ask a second user.')) });
    renderAs('tenant_admin', <RuleSetsScreen />);
    await userEvent.click(await screen.findByRole('button', { name: 'Approve and publish v4' }));
    await userEvent.click(screen.getByRole('button', { name: 'Publish' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('The maker cannot approve their own version. Ask a second user.');
  });

  it('AC-S9A-17 a failed list shows the problem with Try again', async () => {
    mockApi({ 'GET /rulesets': fail(500, problem(500, 'The versions could not be loaded.')) });
    renderAs('credit_risk_manager', <RuleSetsScreen />);
    expect(await screen.findByText('The versions could not be loaded.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });

  it('AC-S9A-17 New draft posts to create and confirms it', async () => {
    const api = mockApi({ 'GET /rulesets': [published], 'POST /rulesets': own, 'GET /rulesets/r3': detail(own) });
    renderAs('credit_risk_manager', <RuleSetsScreen />);
    await userEvent.click(await screen.findByRole('button', { name: 'New draft from Published' }));
    expect(await screen.findByText('Draft v3 created from the Published version.')).toBeInTheDocument();
    expect(api.sent('POST /rulesets')).toHaveLength(1);
  });
});
