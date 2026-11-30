import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import type { CollectionCaseDetailDto, CollectionQueueDto, CollectionsOverviewDto, FeedLoadResultDto } from '@whitebank/core/shared';

vi.mock('next/navigation', async () => {
  const s = await import('./test-support');
  return { useRouter: () => s.router, usePathname: () => s.nav.pathname, useSearchParams: () => new URLSearchParams() };
});

import { CollectionCase } from './components/collection-case';
import { CollectionsScreen } from './components/collections-screen';
import { fail, mockApi, problem, renderAs } from './test-support';

beforeEach(() => vi.clearAllMocks());

const overview: CollectionsOverviewDto = {
  simulated: true,
  buckets: [
    { bucket: '1-30', cases: 1, overdueTotal: '3250.00' },
    { bucket: '31-60', cases: 1, overdueTotal: '8400.50' },
    { bucket: '61-90', cases: 1, overdueTotal: '21300.00' },
    { bucket: '90+', cases: 1, overdueTotal: '45999.99' },
  ],
};
const teresaRow = {
  id: 'c2', accountNumber: 'SIM-D-0002', borrowerName: 'Teresa Villanueva', daysPastDue: 34, bucket: '31-60',
  overdueAmount: '8400.50', outstandingBalance: '48000.00', openPromise: null, source: 'seed', applicationId: null, missedInstallments: [], simulated: true as const,
};
const queue: CollectionQueueDto = { simulated: true, items: [teresaRow] };
const loaded: FeedLoadResultDto = { simulated: true, asOf: '2026-11-30', opened: 4, refreshed: 0, cured: 0, promisesKept: 0, promisesBroken: 0 };

const detail = (over: Partial<CollectionCaseDetailDto> = {}): CollectionCaseDetailDto => ({
  ...teresaRow,
  status: 'open', source: 'seed', configVersion: 'v1', lastFeedDate: '2026-11-30',
  contacts: [{ id: 'k1', channel: 'call', outcome: 'reached', note: 'Asked for more time.', collectorName: 'Jun Ramos', occurredAt: '2026-11-30T02:00:00.000Z', configVersion: 'v1' }],
  promises: [{ id: 'p1', contactId: 'k1', amount: '5000.00', dueDate: '2026-12-03', status: 'open', resolvedAt: null }],
  history: [
    { id: 'h1', kind: 'opened', actorType: 'system', actorName: 'System', detail: {}, occurredAt: '2026-11-30T01:00:00.000Z', simulated: true },
    { id: 'h2', kind: 'contact', actorType: 'user', actorName: 'Jun Ramos', detail: {}, occurredAt: '2026-11-30T02:00:00.000Z', simulated: true },
  ],
  ...over,
  contactWindow: over.contactWindow ?? { start: '08:00', end: '19:00', timeZone: 'Asia/Manila' },
});

describe('AC-S8A-22 the Collections page', () => {
  it('shows the buckets, the queue, the simulated label and a link per case', async () => {
    mockApi({ 'GET /collections/overview': overview, 'GET /collections/queue': queue });
    renderAs('collections', <CollectionsScreen />);
    const link = await screen.findByRole('link', { name: /Teresa Villanueva, 34 days past due, .*8,400.50 overdue, Simulated seed$/ });
    expect(link).toHaveAttribute('href', '/collections/c2');
    expect(screen.getByText('1-30 days past due')).toBeInTheDocument();
    expect(screen.getByText('90+ days past due')).toBeInTheDocument();
    expect(screen.getAllByText('Simulated').length).toBeGreaterThan(0);
    expect(screen.getByText(/the feed, the loans and every figure here are simulated/i)).toBeInTheDocument();
    expect(screen.getByText('1 open case')).toBeInTheDocument();
  });

  it('a bucket tile filters the queue through the API', async () => {
    const api = mockApi({ 'GET /collections/overview': overview, 'GET /collections/queue': queue, 'GET /collections/queue?bucket=31-60': queue });
    renderAs('collections', <CollectionsScreen />);
    fireEvent.click(await screen.findByRole('button', { name: /31-60 days past due/ }));
    await waitFor(() => expect(api.sent('GET /collections/queue?bucket=31-60')).toHaveLength(1));
    expect(screen.getByRole('button', { name: /31-60 days past due/ })).toHaveAttribute('aria-pressed', 'true');
  });

  it('loading the daily feed shows the result in words and refreshes the queue', async () => {
    const api = mockApi({ 'GET /collections/overview': overview, 'GET /collections/queue': queue, 'POST /collections/feed/load': loaded });
    renderAs('collections', <CollectionsScreen />);
    fireEvent.click(await screen.findByRole('button', { name: 'Load the daily feed' }));
    expect(await screen.findByText('Feed loaded: 4 opened, 0 refreshed, 0 cured.')).toBeInTheDocument();
    await waitFor(() => expect(api.sent('GET /collections/queue').length).toBeGreaterThan(1));
  });

  it('shows the empty state when there is no open case', async () => {
    mockApi({ 'GET /collections/overview': overview, 'GET /collections/queue': { simulated: true, items: [] } });
    renderAs('collections', <CollectionsScreen />);
    expect(await screen.findByText(/No open cases/)).toBeInTheDocument();
  });

  it('another role that opens the page sees a clear not-allowed message and no case data', async () => {
    mockApi({
      'GET /collections/overview': fail(403, problem(403, 'Forbidden resource')),
      'GET /collections/queue': fail(403, problem(403, 'Forbidden resource')),
    });
    renderAs('loan_officer', <CollectionsScreen />);
    expect((await screen.findAllByText('Only the Collections team can work collection cases.')).length).toBeGreaterThan(0);
    expect(screen.queryByText('Teresa Villanueva')).not.toBeInTheDocument();
  });
});

describe('AC-S8A-22 the case page', () => {
  it('shows the loan, the promise, the contact log with its note, and the case history', async () => {
    mockApi({ 'GET /collections/cases/c2': detail() });
    renderAs('collections', <CollectionCase id="c2" />);
    expect(await screen.findByRole('heading', { name: 'Teresa Villanueva' })).toBeInTheDocument();
    expect(screen.getByText(/8,400\.50/, { selector: 'p.text-3xl' })).toBeInTheDocument();
    expect(screen.getByText(/of .*48,000\.00 outstanding/)).toBeInTheDocument();
    expect(screen.getByText('34 days past due, bucket 31-60')).toBeInTheDocument();
    expect(screen.getByText(/5,000\.00 by 2026-12-03/)).toBeInTheDocument();
    expect(screen.getAllByText('Open', { selector: 'span.rounded-full' }).length).toBeGreaterThan(0);
    expect(screen.getByText('Call: Reached')).toBeInTheDocument();
    expect(screen.getByText('Asked for more time.')).toBeInTheDocument();
    expect(screen.getByText('Case opened from the feed')).toBeInTheDocument();
    expect(screen.getAllByText('Simulated').length).toBeGreaterThan(0);
  });

  it('shows the contact-rule refusal in words and keeps the form', async () => {
    const text = 'Contacts are allowed from 08:00 to 19:00 (Asia/Manila). It is 22:30 now.';
    mockApi({ 'GET /collections/cases/c2': detail(), 'POST /collections/cases/c2/contacts': fail(422, problem(422, text)) });
    renderAs('collections', <CollectionCase id="c2" />);
    await screen.findByRole('heading', { name: 'Teresa Villanueva' });
    fireEvent.change(screen.getByLabelText('Channel'), { target: { value: 'call' } });
    fireEvent.change(screen.getByLabelText('Outcome'), { target: { value: 'no_answer' } });
    fireEvent.click(screen.getByRole('button', { name: 'Log contact' }));
    expect(await screen.findByText(text)).toBeInTheDocument();
    expect(screen.getByLabelText('Channel')).toHaveValue('call');
  });

  it('checks the form before calling the API and shows the promise fields only for a promise', async () => {
    const api = mockApi({ 'GET /collections/cases/c2': detail() });
    renderAs('collections', <CollectionCase id="c2" />);
    await screen.findByRole('heading', { name: 'Teresa Villanueva' });
    expect(screen.queryByLabelText('Promised amount')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Log contact' }));
    expect(await screen.findByText('Choose how you contacted the borrower.')).toBeInTheDocument();
    expect(screen.getByText('Choose the outcome of the contact.')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Channel'), { target: { value: 'call' } });
    fireEvent.change(screen.getByLabelText('Outcome'), { target: { value: 'promise_to_pay' } });
    fireEvent.click(screen.getByRole('button', { name: 'Log contact' }));
    expect(await screen.findByText(/Enter the promised amount/)).toBeInTheDocument();
    expect(screen.getByText('Choose the date the borrower promised to pay.')).toBeInTheDocument();
    expect(api.sent('POST /collections/cases/c2/contacts')).toHaveLength(0);
  });

  it('announces a form error, and clears it as soon as that field is fixed', async () => {
    mockApi({ 'GET /collections/cases/c2': detail() });
    renderAs('collections', <CollectionCase id="c2" />);
    await screen.findByText('Log a contact');
    const outcome = screen.getByLabelText('Outcome');
    expect(outcome).not.toHaveAttribute('aria-describedby');
    fireEvent.click(screen.getByRole('button', { name: 'Log contact' }));
    expect(screen.getByText('Choose the outcome of the contact.')).toHaveAttribute('role', 'alert');
    expect(outcome).toHaveAttribute('aria-describedby', 'outcome-error');
    fireEvent.change(outcome, { target: { value: 'reached' } });
    expect(screen.queryByText('Choose the outcome of the contact.')).not.toBeInTheDocument();
    expect(outcome).not.toHaveAttribute('aria-invalid');
    expect(outcome).not.toHaveAttribute('aria-describedby');
    expect(screen.getByText('Choose how you contacted the borrower.')).toHaveAttribute('role', 'alert'); // the other field's error stays until that field is fixed
  });

  it('sends a promise as decimal string and date', async () => {
    const api = mockApi({ 'GET /collections/cases/c2': detail(), 'POST /collections/cases/c2/contacts': detail() });
    renderAs('collections', <CollectionCase id="c2" />);
    await screen.findByRole('heading', { name: 'Teresa Villanueva' });
    fireEvent.change(screen.getByLabelText('Channel'), { target: { value: 'call' } });
    fireEvent.change(screen.getByLabelText('Outcome'), { target: { value: 'promise_to_pay' } });
    fireEvent.change(screen.getByLabelText('Promised amount'), { target: { value: '5000.00' } });
    fireEvent.change(screen.getByLabelText('Promised date'), { target: { value: '2026-12-03' } });
    fireEvent.click(screen.getByRole('button', { name: 'Log contact' }));
    await waitFor(() => expect(api.sent('POST /collections/cases/c2/contacts')).toHaveLength(1));
    expect(JSON.parse(api.sent('POST /collections/cases/c2/contacts')[0].init!.body as string)).toEqual({
      channel: 'call', outcome: 'promise_to_pay', promiseAmount: '5000.00', promiseDate: '2026-12-03',
    });
  });

  it('AC-S8A-14 says the contact hours above the form before anything is typed', async () => {
    mockApi({ 'GET /collections/cases/c2': detail() });
    renderAs('collections', <CollectionCase id="c2" />);
    expect(await screen.findByText('Contacts are allowed from 08:00 to 19:00 (Asia/Manila).')).toBeInTheDocument();
  });

  it('AC-S8A-22 moves focus to the first invalid field, and to the refusal message after the API says no', async () => {
    const text = 'Contacts are allowed from 08:00 to 19:00 (Asia/Manila). It is 22:30 now.';
    mockApi({ 'GET /collections/cases/c2': detail(), 'POST /collections/cases/c2/contacts': fail(422, problem(422, text)) });
    renderAs('collections', <CollectionCase id="c2" />);
    await screen.findByRole('heading', { name: 'Teresa Villanueva' });
    fireEvent.click(screen.getByRole('button', { name: 'Log contact' }));
    await waitFor(() => expect(screen.getByLabelText('Channel')).toHaveFocus(), { timeout: 4000 });
    fireEvent.change(screen.getByLabelText('Channel'), { target: { value: 'call' } });
    fireEvent.change(screen.getByLabelText('Outcome'), { target: { value: 'no_answer' } });
    fireEvent.click(screen.getByRole('button', { name: 'Log contact' }));
    const message = await screen.findByText(text);
    await waitFor(() => expect(message.closest('[tabindex="-1"]')).toHaveFocus(), { timeout: 4000 });
  });

  it('a cured case has no form and says why', async () => {
    mockApi({ 'GET /collections/cases/c2': detail({ status: 'cured' }) });
    renderAs('collections', <CollectionCase id="c2" />);
    expect(await screen.findByText(/This case is cured/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Log contact' })).not.toBeInTheDocument();
  });

  it('another role sees the not-allowed message and no case data', async () => {
    mockApi({ 'GET /collections/cases/c2': fail(403, problem(403, 'Forbidden resource')) });
    renderAs('approver', <CollectionCase id="c2" />);
    expect(await screen.findByText('Only the Collections team can work collection cases.')).toBeInTheDocument();
    expect(screen.queryByText('SIM-D-0002')).not.toBeInTheDocument();
  });
});
