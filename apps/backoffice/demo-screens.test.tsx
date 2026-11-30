import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import type { BookedLoanListDto, CollectionCaseDetailDto, MarkedInstallmentDto } from '@whitebank/core/shared';

vi.mock('next/navigation', async () => {
  const s = await import('./test-support');
  return { useRouter: () => s.router, usePathname: () => s.nav.pathname, useSearchParams: () => new URLSearchParams() };
});

import { CollectionCase } from './components/collection-case';
import { DemoScreen } from './components/demo-screen';
import { fail, mockApi, problem, renderAs } from './test-support';

beforeEach(() => vi.clearAllMocks());

const loans: BookedLoanListDto = {
  simulated: true,
  items: [{ simulated: true, accountNumber: 'SIM-1234567890', applicationId: 'app-0001-xxxx', borrowerName: 'Maria Santos', tenorMonths: 12, missedInstallments: [2] }],
};
const marked: MarkedInstallmentDto = { simulated: true, accountNumber: 'SIM-1234567890', installment: 1, daysPastDue: 35, dueDate: '2026-10-26', amount: '5208.33' };
const MARK = 'POST /dev/booked-loans/SIM-1234567890/missed-installments';

async function openForm() {
  fireEvent.click(await screen.findByRole('button', { name: /Choose Maria Santos/ }));
  return screen.findByLabelText('Installment');
}

describe('AC-S8B-16 the Demo operator page', () => {
  it('shows the empty state', async () => {
    mockApi({ 'GET /dev/booked-loans': { simulated: true, items: [] } });
    renderAs('demo_operator', <DemoScreen />);
    expect(await screen.findByText(/No loan has been booked yet/)).toBeInTheDocument();
  });

  it('lists the booked loans in words and disables missed installments in the select', async () => {
    mockApi({ 'GET /dev/booked-loans': loans });
    renderAs('demo_operator', <DemoScreen />);
    expect(await screen.findByText('Maria Santos')).toBeInTheDocument();
    expect(screen.getByText('12 installments')).toBeInTheDocument();
    expect(screen.getByText('Missed: 2')).toBeInTheDocument();
    await openForm();
    expect(screen.getByRole('option', { name: '2 (missed)' })).toBeDisabled();
    expect(screen.getByLabelText('Days past due')).toHaveValue(1);
    expect(screen.getByText('A mark cannot be undone.')).toBeInTheDocument();
  });

  it('marks an installment and shows the stored result labelled Simulated', async () => {
    const api = mockApi({ 'GET /dev/booked-loans': loans, [MARK]: marked });
    renderAs('demo_operator', <DemoScreen />);
    fireEvent.change(await openForm(), { target: { value: '1' } });
    fireEvent.change(screen.getByLabelText('Days past due'), { target: { value: '35' } });
    fireEvent.click(screen.getByRole('button', { name: 'Mark missed' }));
    expect(await screen.findByRole('status')).toHaveTextContent(/Installment 1 of SIM-1234567890 marked missed, 35 days past due, due 2026-10-26, .*5,208\.33\. Simulated\./);
    expect(JSON.parse(String(api.calls.find((c) => c.key === MARK)?.init?.body))).toEqual({ installment: 1, daysPastDue: 35 });
  });

  it('shows a field error before calling the API', async () => {
    const api = mockApi({ 'GET /dev/booked-loans': loans, [MARK]: marked });
    renderAs('demo_operator', <DemoScreen />);
    await openForm();
    fireEvent.click(screen.getByRole('button', { name: 'Mark missed' }));
    expect(await screen.findByText('Choose an installment from 1 to 12.')).toBeInTheDocument();
    expect(api.calls.some((c) => c.key === MARK)).toBe(false);
  });

  it('announces a field error, clears it when the field is fixed, and points aria-describedby only at what exists', async () => {
    mockApi({ 'GET /dev/booked-loans': loans, [MARK]: marked });
    renderAs('demo_operator', <DemoScreen />);
    const select = await openForm();
    expect(select).not.toHaveAttribute('aria-describedby');
    fireEvent.click(screen.getByRole('button', { name: 'Mark missed' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Choose an installment from 1 to 12.');
    expect(select).toHaveAttribute('aria-describedby', 'installment-error');
    fireEvent.change(select, { target: { value: '1' } });
    expect(screen.queryByText('Choose an installment from 1 to 12.')).not.toBeInTheDocument();
    expect(select).not.toHaveAttribute('aria-invalid');
    expect(select).not.toHaveAttribute('aria-describedby');
  });

  it('shows the API 422 beside the field', async () => {
    mockApi({ 'GET /dev/booked-loans': loans, [MARK]: fail(422, problem(422, 'Invalid', [{ field: 'daysPastDue', message: 'Must be at most 365.' }])) });
    renderAs('demo_operator', <DemoScreen />);
    fireEvent.change(await openForm(), { target: { value: '1' } });
    fireEvent.click(screen.getByRole('button', { name: 'Mark missed' }));
    expect(await screen.findByText('Must be at most 365.')).toBeInTheDocument();
  });

  it('words the 409 and the 403 as alerts', async () => {
    mockApi({ 'GET /dev/booked-loans': loans, [MARK]: fail(409, problem(409, 'x')) });
    renderAs('demo_operator', <DemoScreen />);
    fireEvent.change(await openForm(), { target: { value: '1' } });
    fireEvent.click(screen.getByRole('button', { name: 'Mark missed' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('That installment is already marked missed.');
  });

  it('words the 403 of demo mode off', async () => {
    mockApi({ 'GET /dev/booked-loans': loans, [MARK]: fail(403, problem(403, 'off')) });
    renderAs('demo_operator', <DemoScreen />);
    fireEvent.change(await openForm(), { target: { value: '1' } });
    fireEvent.click(screen.getByRole('button', { name: 'Mark missed' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/demo mode is on/);
  });

  it('another role sees the not-allowed message and no data call is made', async () => {
    const api = mockApi({ 'GET /dev/booked-loans': loans });
    renderAs('collections', <DemoScreen />);
    expect(await screen.findByRole('alert')).toHaveTextContent('Only the demo operator can use this page.');
    expect(screen.queryByText('Maria Santos')).not.toBeInTheDocument();
    await waitFor(() => expect(api.calls.filter((c) => c.key.includes('/dev/'))).toHaveLength(0));
  });
});

describe('AC-S8B-16 the booked case page', () => {
  const booked = (): CollectionCaseDetailDto => ({
    id: 'c9', accountNumber: 'SIM-1234567890', borrowerName: 'Maria Santos', daysPastDue: 35, bucket: '31-60', overdueAmount: '5208.33', outstandingBalance: '100000.00',
    source: 'booked', applicationId: 'abcd1234-0000', missedInstallments: [{ number: 1, dueDate: '2026-10-26', amount: '5208.33' }], simulated: true,
    status: 'open', configVersion: 'v1', lastFeedDate: '2026-11-30', contacts: [], promises: [],
    history: [
      { id: 'h1', kind: 'opened', actorType: 'system', actorName: 'System', detail: { source: 'booked' }, occurredAt: '2026-11-30T01:00:00.000Z', simulated: true },
      { id: 'h2', kind: 'installment_missed', actorType: 'user', actorName: 'Demo Operator', detail: { installment: 2 }, occurredAt: '2026-11-30T02:00:00.000Z', simulated: true },
    ],
    contactWindow: { start: '08:00', end: '19:00', timeZone: 'Asia/Manila' },  });

  it('Collections sees the source, the application reference as text, the missed installments and the new history words', async () => {
    mockApi({ 'GET /collections/cases/c9': booked() });
    renderAs('collections', <CollectionCase id="c9" />);
    expect(await screen.findByText('Booked loan')).toBeInTheDocument();
    expect(screen.getByText('abcd1234')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Open application' })).not.toBeInTheDocument();
    expect(screen.getByText('Missed installments')).toBeInTheDocument();
    expect(screen.getByText(/Installment 1, due 2026-10-26/)).toBeInTheDocument();
    expect(screen.getByText(/Case opened from the feed \(booked loan\)/)).toBeInTheDocument();
    expect(screen.getByText(/Installment 2 marked missed by the demo operator/)).toBeInTheDocument();
    expect(screen.getByText('Installment 2 was marked missed after the last feed load. It counts in these figures after the next load.')).toBeInTheDocument();
  });

  it('a role that may open applications gets the link', async () => {
    mockApi({ 'GET /collections/cases/c9': booked() });
    renderAs('loan_officer', <CollectionCase id="c9" />);
    expect(await screen.findByRole('link', { name: 'Open application' })).toHaveAttribute('href', '/applications/abcd1234-0000');
  });
});
