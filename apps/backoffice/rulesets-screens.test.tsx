import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { DEFAULT_TENANT_SETTINGS, type RuleSetDetailDto, type RuleSetVersionDto } from '@whitebank/core/shared';

vi.mock('next/navigation', async () => {
  const s = await import('./test-support');
  return { useRouter: () => s.router, usePathname: () => s.nav.pathname, useSearchParams: () => new URLSearchParams() };
});

import { RuleSetsScreen } from './components/rulesets-screen';
import { USERS, fail, mockApi, problem, renderAs } from './test-support';

beforeEach(() => vi.clearAllMocks());

const RINA = '1c000000-0000-4000-8000-000000000002';
const CARLOS = '1c000000-0000-4000-8000-000000000007';
const APPROVERS = [{ id: RINA, name: 'Rina Aquino' }, { id: CARLOS, name: 'Carlos Mendoza' }];
/** Every screen test reads the approvers and the change log, as the page does. */
const BASE = { 'GET /rulesets/approvers': APPROVERS, 'GET /rulesets/change-log': [] as unknown[] };
const version = (over: Partial<RuleSetVersionDto>): RuleSetVersionDto => ({
  effectiveFrom: null, inForce: false,
  id: 'r1', version: 'v1', status: 'published', basedOnVersion: null, draftedBy: null, draftedByName: null, approvedBy: null, approvedByName: null,
  publishedAt: '2026-11-29T01:00:00.000Z', rejectionReason: null, createdAt: '2026-11-29T00:00:00.000Z',
  bands: { approveMin: 700, referMin: 600, maxAutoAmount: '150000.00' }, authorityLimits: { [RINA]: '1000000.00' }, ...over,
});
const own = version({ id: 'r3', version: 'v3', status: 'draft', basedOnVersion: 'v2', draftedBy: USERS.credit_risk_manager.id, draftedByName: 'Celia Ortiz', publishedAt: null });
const others = version({ id: 'r4', version: 'v4', status: 'in_review', basedOnVersion: 'v2', draftedBy: 'someone-else', draftedByName: 'Leo Santiago', publishedAt: null });
const ownReview = version({ id: 'r5', version: 'v5', status: 'in_review', draftedBy: USERS.credit_risk_manager.id, draftedByName: 'Celia Ortiz', publishedAt: null });
const published = version({ id: 'r2', version: 'v2', approvedByName: 'Leo Santiago', inForce: true, effectiveFrom: '2026-11-29T01:00:00.000Z' });
const archived = version({ id: 'r0', version: 'v1', status: 'archived' });
const detail = (v: RuleSetVersionDto): RuleSetDetailDto => ({
  ...v,
  diff: [{ field: 'bands.maxAutoAmount', from: '150000.00', to: '100000.00' }],
  note: 'Changes apply to new applications only; applications already in flight keep the version they started on.',
});
const row = (v: string) => screen.getByRole('heading', { name: v }).closest('li') as HTMLElement;

describe('rule-set screen', () => {
  it('AC-S9A-17 each version shows its badge and only the actions that fit the signed-in user', async () => {
    mockApi({ ...BASE, 'GET /rulesets': [own, others, ownReview, published, archived] });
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
    mockApi({ ...BASE, 'GET /rulesets': [own], 'GET /rulesets/r3': detail(own) });
    renderAs('credit_risk_manager', <RuleSetsScreen />);
    await userEvent.click(await screen.findByRole('button', { name: 'Show details of v3' }));
    expect(await screen.findByText('Largest automatic approval', { selector: 'span' })).toBeInTheDocument();
    expect(screen.getByText(/PHP 150,000\.00/)).toBeInTheDocument();
    expect(screen.getByText(/PHP 100,000\.00/)).toBeInTheDocument();
    expect(screen.getByRole('form', { name: 'Edit v3' })).toBeInTheDocument();
  });

  it('AC-S9A-17 the maker edits and saves; an invalid value disables Save before any request', async () => {
    const api = mockApi({ ...BASE, 'GET /rulesets': [own], 'GET /rulesets/r3': detail(own), 'PUT /rulesets/r3': own });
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
      effectiveFrom: null,
    });
  });

  it('AC-S9A-17 a checker rejects only with a reason', async () => {
    const api = mockApi({ ...BASE, 'GET /rulesets': [others], 'POST /rulesets/r4/reject': version({ ...others, status: 'draft' }) });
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
    mockApi({ ...BASE, 'GET /rulesets': [others], 'POST /rulesets/r4/approve': fail(403, problem(403, 'The maker cannot approve their own version. Ask a second user.')) });
    renderAs('tenant_admin', <RuleSetsScreen />);
    await userEvent.click(await screen.findByRole('button', { name: 'Approve and publish v4' }));
    await userEvent.click(screen.getByRole('button', { name: 'Publish' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('The maker cannot approve their own version. Ask a second user.');
  });

  it('AC-S9A-17 a failed list shows the problem with Try again', async () => {
    mockApi({ ...BASE, 'GET /rulesets': fail(500, problem(500, 'The versions could not be loaded.')) });
    renderAs('credit_risk_manager', <RuleSetsScreen />);
    expect(await screen.findByText('The versions could not be loaded.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });

  it('AC-S9A-17 New draft posts to create and confirms it', async () => {
    const api = mockApi({ ...BASE, 'GET /rulesets': [published], 'POST /rulesets': own, 'GET /rulesets/r3': detail(own) });
    renderAs('credit_risk_manager', <RuleSetsScreen />);
    await userEvent.click(await screen.findByRole('button', { name: 'New draft from Published' }));
    expect(await screen.findByText('Draft v3 created from the Published version.')).toBeInTheDocument();
    expect(api.sent('POST /rulesets')).toHaveLength(1);
  });

  it('AC-S9A-25 each version shows its effective date and whether it is in force or scheduled', async () => {
    const scheduled = version({ id: 'r6', version: 'v3', effectiveFrom: '2030-01-02T01:00:00.000Z', inForce: false });
    const asks = version({ ...own, id: 'r7', version: 'v4', effectiveFrom: '2030-02-03T01:00:00.000Z' });
    mockApi({ ...BASE, 'GET /rulesets': [asks, scheduled, published] });
    renderAs('credit_risk_manager', <RuleSetsScreen />);
    await screen.findByRole('heading', { name: 'v3' });
    expect(within(row('v2')).getByText(/^In force since /)).toBeInTheDocument();
    expect(within(row('v3')).getByText(/^Scheduled: takes effect /)).toBeInTheDocument();
    expect(within(row('v3')).getByText('Scheduled', { selector: 'span' })).toBeInTheDocument();
    expect(within(row('v3')).queryByRole('button', { name: /Roll back/ })).toBeNull();
    expect(within(row('v4')).getByText(/^Asks to take effect /)).toBeInTheDocument();
  });

  it('AC-S9A-25 the maker sets the date; a past date disables Save with a message', async () => {
    const api = mockApi({ ...BASE, 'GET /rulesets': [own], 'GET /rulesets/r3': detail(own), 'PUT /rulesets/r3': own });
    renderAs('credit_risk_manager', <RuleSetsScreen />);
    await userEvent.click(await screen.findByRole('button', { name: 'Show details of v3' }));
    const field = await screen.findByLabelText(/^Takes effect \(date and time in .+, optional\)$/);
    expect(screen.getByText(/Leave it empty to take effect when it is approved/)).toBeInTheDocument();
    fireEvent.change(field, { target: { value: '2020-01-01T09:00' } });
    expect(screen.getByRole('button', { name: 'Save draft' })).toBeDisabled();
    expect(screen.getByText('must be in the future')).toBeInTheDocument();
    fireEvent.change(field, { target: { value: '2999-01-02T09:30' } });
    expect(screen.getByRole('button', { name: 'Save draft' })).toBeEnabled();
    await userEvent.click(screen.getByRole('button', { name: 'Save draft' }));
    await waitFor(() => expect(api.sent('PUT /rulesets/r3')).toHaveLength(1));
    const body = JSON.parse(String(api.sent('PUT /rulesets/r3')[0].init?.body));
    expect(new Date(body.effectiveFrom).getFullYear()).toBe(2999);
    expect(body.effectiveFrom).toMatch(/Z$/);
  });

  it('AC-S9A-26 the change log lists the steps with who, when and the note', async () => {
    mockApi({
      ...BASE,
      'GET /rulesets': [published],
      'GET /rulesets/change-log': [
        { id: 'l1', version: 'v3', action: 'draft', actorId: 'u7', actorName: 'Celia Ortiz', at: '2026-11-29T01:00:00.000Z', note: null },
        { id: 'l2', version: 'v3', action: 'publish', actorId: 'u8', actorName: 'Leo Santiago', at: '2026-11-29T02:00:00.000Z', note: 'Takes effect 2030-01-02T01:00:00.000Z' },
      ],
    });
    renderAs('tenant_admin', <RuleSetsScreen />);
    const log = await screen.findByRole('region', { name: 'Change log' });
    const items = await within(log).findAllByRole('listitem');
    expect(items.map((i) => i.textContent)).toEqual([
      expect.stringContaining('Celia Ortiz drafted v3'),
      expect.stringMatching(/Leo Santiago approved v3.*Takes effect 2030-01-02/),
    ]);
  });

  it('AC-S9A-27 approvers are shown by name in the form and the diff, and no id appears', async () => {
    const withDiff: RuleSetDetailDto = { ...detail(own), diff: [{ field: `authorityLimits.${RINA}`, from: '1000000.00', to: '500000.00' }] };
    mockApi({ ...BASE, 'GET /rulesets': [own], 'GET /rulesets/r3': withDiff });
    renderAs('credit_risk_manager', <RuleSetsScreen />);
    await userEvent.click(await screen.findByRole('button', { name: 'Show details of v3' }));
    expect(await screen.findAllByText(/Approver limit: Rina Aquino/)).not.toHaveLength(0);
    expect(screen.getByLabelText('Approver limit: Rina Aquino')).toBeInTheDocument();
    expect(document.body.textContent).not.toContain(RINA);
    expect(document.body.textContent).not.toContain('1c000000');
  });

  it('AC-S9A-28 the maker adds a limit for another approver by name; an empty amount blocks Save; the edit carries both limits', async () => {
    const api = mockApi({ ...BASE, 'GET /rulesets': [own], 'GET /rulesets/r3': detail(own), 'PUT /rulesets/r3': own });
    renderAs('credit_risk_manager', <RuleSetsScreen />);
    await userEvent.click(await screen.findByRole('button', { name: 'Show details of v3' }));
    const add = await screen.findByLabelText('Add a limit for another approver');
    expect(within(add).getAllByRole('option').map((o) => o.textContent)).toEqual(['Choose an approver', 'Carlos Mendoza']);
    await userEvent.selectOptions(add, 'Carlos Mendoza');
    const amount = await screen.findByLabelText('Approver limit: Carlos Mendoza');
    expect(amount).toHaveValue('');
    expect(screen.getByRole('button', { name: 'Save draft' })).toBeDisabled();
    expect(screen.queryByLabelText('Add a limit for another approver')).toBeNull(); // no approver left to add
    await userEvent.type(amount, '100000.00');
    await userEvent.click(screen.getByRole('button', { name: 'Save draft' }));
    await waitFor(() => expect(api.sent('PUT /rulesets/r3')).toHaveLength(1));
    expect(JSON.parse(String(api.sent('PUT /rulesets/r3')[0].init?.body)).authorityLimits).toEqual({ [RINA]: '1000000.00', [CARLOS]: '100000.00' });
  });

  it('AC-S9A-33 the date label names the tenant zone', async () => {
    mockApi({ ...BASE, 'GET /rulesets': [own], 'GET /rulesets/r3': detail(own) });
    renderAs('credit_risk_manager', <RuleSetsScreen />, { ...DEFAULT_TENANT_SETTINGS, timeZone: 'America/New_York' });
    await userEvent.click(await screen.findByRole('button', { name: 'Show details of v3' }));
    expect(await screen.findByLabelText('Takes effect (date and time in America/New_York, optional)')).toBeInTheDocument();
  });

  it('AC-S9A-31 a draft whose stored date has passed can still be saved', async () => {
    const past = { ...own, effectiveFrom: '2020-01-01T01:00:00.000Z' };
    mockApi({ ...BASE, 'GET /rulesets': [past], 'GET /rulesets/r3': detail(past) });
    renderAs('credit_risk_manager', <RuleSetsScreen />);
    await userEvent.click(await screen.findByRole('button', { name: 'Show details of v3' }));
    await screen.findByLabelText('Approve from score');
    expect(screen.getByRole('button', { name: 'Save draft' })).toBeEnabled();
  });

  it('AC-S9A-33 Details points at its region; an unsaved edit survives opening another version and coming back', async () => {
    mockApi({ ...BASE, 'GET /rulesets': [own, others], 'GET /rulesets/r3': detail(own), 'GET /rulesets/r4': detail(others) });
    renderAs('credit_risk_manager', <RuleSetsScreen />);
    const first = await screen.findByRole('button', { name: 'Show details of v3' });
    expect(first.getAttribute('aria-controls')).toBeTruthy();
    expect(document.getElementById(first.getAttribute('aria-controls') as string)).not.toBeNull();
    await userEvent.click(first);
    const approve = await screen.findByLabelText('Approve from score');
    await userEvent.clear(approve);
    await userEvent.type(approve, '720');
    await userEvent.click(screen.getByRole('button', { name: 'Show details of v4' }));
    expect(await screen.findByRole('region', { name: 'Details of v4' })).toBeVisible();
    expect(screen.getByRole('region', { name: 'Details of v3' })).toBeVisible(); // several may be open
    await userEvent.click(screen.getByRole('button', { name: 'Hide details of v3' }));
    expect(screen.queryByRole('region', { name: 'Details of v3' })).toBeNull(); // hidden, still mounted
    await userEvent.click(screen.getByRole('button', { name: 'Show details of v3' }));
    expect(screen.getByLabelText('Approve from score')).toHaveValue('720');
  });

  it('AC-S9A-33 a limit error is linked to its input and a new limit input takes focus', async () => {
    mockApi({ ...BASE, 'GET /rulesets': [own], 'GET /rulesets/r3': detail(own) });
    renderAs('credit_risk_manager', <RuleSetsScreen />);
    await userEvent.click(await screen.findByRole('button', { name: 'Show details of v3' }));
    await userEvent.selectOptions(await screen.findByLabelText('Add a limit for another approver'), 'Carlos Mendoza');
    const amount = await screen.findByLabelText('Approver limit: Carlos Mendoza');
    expect(amount).toHaveFocus();
    expect(amount).toBeInvalid();
    const err = document.getElementById(amount.getAttribute('aria-describedby') as string);
    expect(err).toHaveTextContent(/\S/);
    expect(err?.id).toBe(`r3-limit-${CARLOS}-err`);
  });
  it('AC-S9A-29 a draft with no limits says why Save is off, and a refused rollback names the reason', async () => {
    const noLimits = version({ ...own, authorityLimits: {} });
    mockApi({ ...BASE, 'GET /rulesets': [noLimits, archived], 'GET /rulesets/r3': detail(noLimits), 'POST /rulesets/r0/rollback': fail(422, problem(422, 'The request has invalid fields.', [{ field: 'authorityLimits', message: 'needs at least one approver limit' }])) });
    renderAs('credit_risk_manager', <RuleSetsScreen />);
    await userEvent.click(await screen.findByRole('button', { name: 'Show details of v3' }));
    expect(await screen.findByText(/needs at least one approver limit\. Add a limit/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save draft' })).toBeDisabled();
    await userEvent.click(within(row('v1')).getByRole('button', { name: 'Roll back to this v1' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Create draft' }));
    expect(await screen.findByText(/invalid fields\. needs at least one approver limit/)).toBeInTheDocument();
  });
});
