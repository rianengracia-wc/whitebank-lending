import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { BookedLoanListDto, CollectionCaseDetailDto, MarkedInstallmentDto, SimulatorName, SimulatorState, SimulatorStateDto } from '@whitebank/core/shared';

vi.mock('next/navigation', async () => {
  const s = await import('../../test-support');
  return { useRouter: () => s.router, usePathname: () => s.nav.pathname, useSearchParams: () => new URLSearchParams() };
});

import { CollectionCase } from '../collections/collection-case';
import { DemoScreen } from './demo-screen';
import { fail, mockApi, problem, renderAs } from '../../test-support';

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

  it('AC-S12A-07 another role makes no call to /dev/simulators and sees no switch section', async () => {
    const api = mockApi({ 'GET /dev/booked-loans': loans });
    renderAs('loan_ops', <DemoScreen />);
    expect(await screen.findByRole('alert')).toHaveTextContent('Only the demo operator can use this page.');
    expect(screen.queryByText('Simulate a failure')).not.toBeInTheDocument();
    await new Promise((r) => setTimeout(r, 20));
    expect(api.calls.filter((c) => c.key.includes('/dev/simulators'))).toHaveLength(0);
  });
});

const NAMES: SimulatorName[] = ['bureau', 'kyc_aml', 'core', 'delinquency_feed', 'virus_scan', 'ocr'];
const OFF: SimulatorState = { mode: 'off', remaining: null };
const OUT3: SimulatorState = { mode: 'outage', remaining: 3 };
const CORE_BTN = 'Make the next booking fail';
const BUREAU_BTN = 'Make the next bureau check fail';

/** An in-memory API: GET returns the state and a PUT changes it first, as the real switches do. `gate` holds every PUT until released. */
function switchApi(initial: Partial<SimulatorStateDto> = {}, extra: Record<string, unknown> = {}, gate?: Promise<void>) {
  const state = Object.fromEntries(NAMES.map((n) => [n, initial[n] ?? OFF])) as SimulatorStateDto;
  const routes: Record<string, unknown> = { 'GET /dev/booked-loans': loans, 'GET /dev/simulators': () => ({ ...state }), ...extra };
  for (const n of NAMES) routes[`PUT /dev/simulators/${n}`] ??= () => state[n];
  const api = mockApi(routes as Parameters<typeof mockApi>[0]);
  const real = fetch as unknown as (u: string, i?: RequestInit) => Promise<Response>;
  vi.stubGlobal('fetch', async (u: string, i?: RequestInit) => {
    const m = /^\/api\/bff\/dev\/simulators\/(\w+)$/.exec(u);
    if (i?.method === 'PUT' && m) {
      await gate;
      const b = JSON.parse(String(i.body));
      if (!(`PUT /dev/simulators/${m[1]}` in extra)) state[m[1] as SimulatorName] = b.mode === 'off' ? OFF : { mode: b.mode, remaining: b.times ?? null };
    }
    return real(u, i);
  });
  const puts = () => api.calls.filter((c) => c.key.startsWith('PUT /dev/simulators/'));
  const body = (c: { init?: RequestInit }) => JSON.parse(String(c.init?.body));
  return { api, state, puts, body };
}

const others = async () => within(await screen.findByRole('list', { name: 'Other switches' }));
const card = async (name: string) => within(await screen.findByRole('group', { name }));

describe('AC-S12A the Simulate a failure section', () => {
  it('AC-S12A-01 shows the section, the Simulated label, each failure switch beside its button, the other four and a status summary', async () => {
    switchApi({ core: OUT3, ocr: { mode: 'outage', remaining: null }, bureau: { mode: 'outage', remaining: 1 } });
    renderAs('demo_operator', <DemoScreen />);
    const list = await others();
    expect(screen.getByRole('heading', { name: /Simulate a failure/ })).toBeInTheDocument();
    expect(list.getAllByRole('listitem')).toHaveLength(4);
    expect((await card('Core')).getByText('Outage, 3 calls left')).toBeInTheDocument();
    expect((await card('Bureau')).getByText('Outage, 1 call left')).toBeInTheDocument();
    expect(list.getByText(/^OCR/).closest('li')).toHaveTextContent('OCR: Outage until cleared');
    expect(list.getByText(/^Virus scan/).closest('li')).toHaveTextContent('Virus scan: Working');
    const summary = screen.getByText(/^Armed:/);
    expect(summary).toHaveAttribute('aria-live', 'polite');
    expect(summary).toHaveTextContent('Armed: Bureau (Outage, 1 call left), Core (Outage, 3 calls left), OCR (Outage until cleared).');
    expect(screen.getAllByText(/Simulated/i).length).toBeGreaterThan(1);
  });

  it('AC-S12A-02 the core button sends one PUT with outage and 3 and the state then shows Core outage', async () => {
    const { puts, body } = switchApi();
    renderAs('demo_operator', <DemoScreen />);
    fireEvent.click(await screen.findByRole('button', { name: CORE_BTN }));
    expect(await screen.findByText('No failure is armed.')).toHaveAttribute('aria-live', 'polite');
    const core = await card('Core');
    await waitFor(() => expect(core.getByText('Outage, 3 calls left')).toBeInTheDocument());
    expect(screen.getByText('Armed: Core (Outage, 3 calls left).')).toBeInTheDocument();
    expect(core.getByRole('button', { name: CORE_BTN })).toBeInTheDocument();
    expect(puts().map((c) => c.key)).toEqual(['PUT /dev/simulators/core']);
    expect(body(puts()[0])).toEqual({ mode: 'outage', times: 3 });
  });

  it('AC-S12A-03 the bureau button sends one PUT with outage and 3 and the state then shows Bureau outage', async () => {
    const { puts, body } = switchApi();
    renderAs('demo_operator', <DemoScreen />);
    fireEvent.click(await screen.findByRole('button', { name: BUREAU_BTN }));
    const bureau = await card('Bureau');
    await waitFor(() => expect(bureau.getByText('Outage, 3 calls left')).toBeInTheDocument());
    expect(bureau.getByRole('button', { name: BUREAU_BTN })).toBeInTheDocument();
    expect(puts().map((c) => c.key)).toEqual(['PUT /dev/simulators/bureau']);
    expect(body(puts()[0])).toEqual({ mode: 'outage', times: 3 });
  });

  it('AC-S12A-02 AC-S12A-03 a line under each failure button says what it does', async () => {
    switchApi();
    renderAs('demo_operator', <DemoScreen />);
    for (const label of [CORE_BTN, BUREAU_BTN]) {
      const p = (await screen.findByRole('button', { name: label })).parentElement?.querySelector('p');
      expect(p?.textContent?.length).toBeGreaterThan(10);
    }
  });

  it('AC-S12A-04 Clear all failures sends mode off for the two that are on and for no other', async () => {
    const { puts, body } = switchApi({ core: OUT3, ocr: { mode: 'outage', remaining: null } });
    renderAs('demo_operator', <DemoScreen />);
    fireEvent.click(await screen.findByRole('button', { name: 'Clear all failures' }));
    await waitFor(() => expect(puts()).toHaveLength(2));
    expect(puts().map((c) => c.key).sort()).toEqual(['PUT /dev/simulators/core', 'PUT /dev/simulators/ocr']);
    for (const c of puts()) expect(body(c)).toEqual({ mode: 'off' });
    await waitFor(() => expect(screen.getAllByText('Working')).toHaveLength(6));
    expect(screen.getByText('No failure is armed.')).toBeInTheDocument();
  });

  it('AC-S12A-04 with every switch working Clear all failures is disabled and sends nothing', async () => {
    const { puts } = switchApi();
    renderAs('demo_operator', <DemoScreen />);
    const clear = await screen.findByRole('button', { name: 'Clear all failures' });
    await others();
    expect(clear).toHaveAttribute('aria-disabled', 'true');
    fireEvent.click(clear);
    await new Promise((r) => setTimeout(r, 20));
    expect(puts()).toHaveLength(0);
  });

  it('AC-S12A-05 demo mode off shows a notice as status, no buttons and no PUT', async () => {
    const api = mockApi({ 'GET /dev/booked-loans': loans, 'GET /dev/simulators': fail(403, problem(403, 'Demo mode is off: the simulators cannot be changed.')) });
    renderAs('demo_operator', <DemoScreen />);
    const notice = await screen.findByText(/demo mode is off/i);
    expect(notice.closest('[role="status"]')).not.toBeNull();
    for (const name of [CORE_BTN, BUREAU_BTN, 'Clear all failures']) expect(screen.queryByRole('button', { name })).not.toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(api.calls.filter((c) => c.key.startsWith('PUT'))).toHaveLength(0);
  });

  it('AC-S12A-06 a refused PUT shows the API detail in an alert and re-reads the state', async () => {
    const { api, state } = switchApi({}, { 'PUT /dev/simulators/core': fail(403, problem(403, 'Demo mode is off: nothing changed.')) });
    renderAs('demo_operator', <DemoScreen />);
    fireEvent.click(await screen.findByRole('button', { name: CORE_BTN }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Demo mode is off: nothing changed.');
    await waitFor(() => expect(api.calls.filter((c) => c.key === 'GET /dev/simulators').length).toBeGreaterThanOrEqual(2));
    expect(state.core).toEqual(OFF);
  });

  it('AC-S12A-09 a double press sends one request and the buttons are disabled while it is pending', async () => {
    let release!: () => void;
    const { puts } = switchApi({}, {}, new Promise<void>((r) => (release = r)));
    renderAs('demo_operator', <DemoScreen />);
    const core = await screen.findByRole('button', { name: CORE_BTN });
    fireEvent.click(core);
    fireEvent.click(core);
    expect(await screen.findByRole('button', { name: 'Setting…' })).toHaveAttribute('aria-disabled', 'true');
    const other = screen.getByRole('button', { name: BUREAU_BTN });
    expect(other).toHaveAttribute('aria-disabled', 'true');
    expect(screen.getByRole('button', { name: 'Clear all failures' })).toHaveAttribute('aria-disabled', 'true');
    fireEvent.click(other);
    release();
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Setting…' })).not.toBeInTheDocument());
    expect(puts().map((c) => c.key)).toEqual(['PUT /dev/simulators/core']);
  });

  it('AC-S12A-13 the intro no longer says the switches are used through the API', async () => {
    switchApi();
    renderAs('demo_operator', <DemoScreen />);
    await others();
    expect(screen.queryByText(/used through the API/)).not.toBeInTheDocument();
    expect(screen.getByText(/mark a booked loan/i)).toBeInTheDocument();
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
