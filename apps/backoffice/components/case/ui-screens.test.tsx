import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ApplicantDto, ProductDto } from '@whitebank/core/shared';

vi.mock('next/navigation', async () => {
  const s = await import('../../test-support');
  return { useRouter: () => s.router, usePathname: () => s.nav.pathname, useSearchParams: () => new URLSearchParams() };
});

import { ApplicationForm } from '../applications/application-form';
import { ApplicationsList } from '../applications/applications-list';
import { BookingQueue } from '../booking/booking-queue';
import { CaseView } from './case-view';
import { toApiError } from '../../lib/api';
import { application, approvedDecision, fail, history, loan, mockApi, problem, renderAs, router } from '../../test-support';

beforeEach(() => vi.clearAllMocks());

const applicants: ApplicantDto[] = [{ id: 'ap-1', name: 'Maria Santos' }];
const products: ProductDto[] = [
  { id: 'pr-1', code: 'PL', name: 'Personal loan', minAmount: '5000.00', maxAmount: '500000.00', minTenorMonths: 6, maxTenorMonths: 60, annualRate: '12.00' },
];
const h1s = () => screen.getAllByRole('heading', { level: 1 });

describe('application form', () => {
  async function fill() {
    await screen.findByRole('option', { name: 'Maria Santos' });
    await userEvent.selectOptions(screen.getByLabelText('Applicant'), 'ap-1');
    await userEvent.selectOptions(screen.getByLabelText('Product'), 'pr-1');
    await userEvent.type(screen.getByLabelText('Amount (PHP)'), '150000.00');
    await userEvent.type(screen.getByLabelText('Tenor (months)'), '24');
    for (const box of screen.getAllByRole('checkbox')) await userEvent.click(box);
  }
  const routes = () => ({
    'GET /applicants': applicants,
    'GET /products': products,
  });

  it('has one h1 and three consent checkboxes', async () => {
    mockApi(routes());
    renderAs('loan_officer', <ApplicationForm />);
    expect(h1s()).toHaveLength(1);
    expect(screen.getAllByRole('checkbox')).toHaveLength(3);
    await screen.findByRole('option', { name: 'Personal loan' });
  });

  it('AC-F1-29 asks for confirmation before sending and sends exactly the entered values after', async () => {
    const api = mockApi({ ...routes(), 'POST /applications': application({ id: 'new-1' }) });
    renderAs('loan_officer', <ApplicationForm />);
    await fill();
    await userEvent.click(screen.getByRole('button', { name: 'Submit application' }));
    expect(await screen.findByRole('alertdialog')).toBeInTheDocument();
    expect(api.sent('POST /applications')).toHaveLength(0);
    await userEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Submit application' }));
    await vi.waitFor(() => expect(router.push).toHaveBeenCalledWith('/applications/new-1'));
    const body = JSON.parse(api.sent('POST /applications')[0].init!.body as string);
    expect(body).toEqual({
      applicantId: 'ap-1',
      productId: 'pr-1',
      amount: '150000.00', // still a string
      tenorMonths: 24,
      consents: ['credit_check', 'data_processing', 'terms'],
    });
  });

  it('AC-F1-29 cancelling the confirmation sends nothing', async () => {
    const api = mockApi({ ...routes(), 'POST /applications': application() });
    renderAs('loan_officer', <ApplicationForm />);
    await fill();
    await userEvent.click(screen.getByRole('button', { name: 'Submit application' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Cancel' }));
    expect(api.sent('POST /applications')).toHaveLength(0);
  });

  it('AC-F1-07 a missing consent is shown beside it and nothing is sent', async () => {
    const api = mockApi({ ...routes(), 'POST /applications': application() });
    renderAs('loan_officer', <ApplicationForm />);
    await fill();
    await userEvent.click(screen.getAllByRole('checkbox')[1]); // untick data processing
    await userEvent.click(screen.getByRole('button', { name: 'Submit application' }));
    expect(await screen.findByText('This consent is required')).toBeInTheDocument();
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(api.sent('POST /applications')).toHaveLength(0);
  });

  it('AC-F1-07 a missing amount is shown beside the amount field', async () => {
    mockApi(routes());
    renderAs('loan_officer', <ApplicationForm />);
    await screen.findByRole('option', { name: 'Maria Santos' });
    await userEvent.click(screen.getByRole('button', { name: 'Submit application' }));
    expect(await screen.findByText(/Enter an amount in pesos/)).toBeInTheDocument();
    expect(screen.getByLabelText('Amount (PHP)')).toHaveAttribute('aria-invalid', 'true');
  });

  it('AC-F1-30 API field errors appear beside the right fields and the values are kept', async () => {
    mockApi({
      ...routes(),
      'POST /applications': fail(422, problem(422, 'The request is not valid.', [
        { field: 'amount', message: 'The amount is above the product maximum.' },
      ])),
    });
    renderAs('loan_officer', <ApplicationForm />);
    await fill();
    await userEvent.click(screen.getByRole('button', { name: 'Submit application' }));
    await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Submit application' }));
    const msg = await screen.findByText('The amount is above the product maximum.');
    expect(screen.getByLabelText('Amount (PHP)')).toHaveAccessibleDescription(/above the product maximum/);
    expect(msg).toBeInTheDocument();
    expect(screen.getByLabelText('Amount (PHP)')).toHaveValue('150000.00');
    expect(screen.getByLabelText('Tenor (months)')).toHaveValue('24');
    expect(router.push).not.toHaveBeenCalled();
  });
});

describe('applications list', () => {
  it('shows each status in words, one h1, and the new-application action only to a loan officer', async () => {
    mockApi({ 'GET /applications': [application(), application({ id: 'a2', status: 'Declined', applicantName: 'Joel Cruz' })] });
    const { unmount } = renderAs('loan_officer', <ApplicationsList />);
    expect(await screen.findByText('Auto-approved')).toBeInTheDocument();
    expect(screen.getByText('Declined')).toBeInTheDocument();
    expect(screen.getAllByText('PHP 150,000.00')).toHaveLength(2);
    expect(screen.getAllByText(/24 months, opened/)).toHaveLength(2);
    expect(h1s()).toHaveLength(1);
    expect(screen.getByRole('link', { name: 'New application' })).toBeInTheDocument();
    unmount();
    mockApi({ 'GET /applications': [] });
    renderAs('approver', <ApplicationsList />);
    await screen.findByText('There are no applications yet.');
    expect(screen.queryByRole('link', { name: 'New application' })).not.toBeInTheDocument();
  });
});

describe('case view', () => {
  const base = (status = application().status, extra: Record<string, unknown> = {}) =>
    mockApi({
      'GET /applications/app-1': application({ status }),
      'GET /applications/app-1/history': history,
      'GET /applications/app-1/decision': approvedDecision,
      ...extra,
    });

  it('AC-F1-29 shows the status in words, the decision with reason codes and "Simulated", the offer and the history', async () => {
    base();
    renderAs('approver', <CaseView id="app-1" />);
    expect(await screen.findByText('Auto-approved', { selector: 'span' })).toBeInTheDocument();
    expect(h1s()).toHaveLength(1);
    expect(screen.getByText('Auto-approved by the rules')).toBeInTheDocument();
    expect(screen.getByText(/Score 742, grade A/)).toBeInTheDocument();
    expect(screen.getByText('Score in the approval band')).toBeInTheDocument();
    expect(screen.getAllByText('Simulated').length).toBeGreaterThan(0);
    expect(screen.getAllByText(/PHP 150,000.00/)[0]).toBeInTheDocument();
    expect(screen.getByText('24 months')).toBeInTheDocument();
    expect(screen.getByText(/Submitted the application/)).toBeInTheDocument();
    expect(screen.getByText(/Decided/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /accept|prepare|approve/i })).not.toBeInTheDocument();
  });

  it('AC-F1-29 a decline shows borrower-safe wording only, with no score or rule text', async () => {
    mockApi({
      'GET /applications/app-1': application({ status: 'Declined' }),
      'GET /applications/app-1/history': history,
      'GET /applications/app-1/decision': {
        ...approvedDecision,
        outcome: 'decline',
        score: 540,
        grade: 'D',
        reasonCodes: [{ code: 'R-DTI', staffText: 'Debt-to-income 50% is above 45%', borrowerText: 'Your existing obligations are too high for this loan.' }],
      },
    });
    renderAs('loan_officer', <CaseView id="app-1" />);
    expect(await screen.findByText('Your existing obligations are too high for this loan.')).toBeInTheDocument();
    expect(screen.queryByText(/Debt-to-income/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Score 540/)).not.toBeInTheDocument();
  });

  it('AC-F1-29 accept offer asks first, and cancelling sends nothing and keeps the status', async () => {
    const api = base(undefined, { 'POST /applications/app-1/accept-offer': application({ status: 'Offer accepted' }) });
    renderAs('loan_officer', <CaseView id="app-1" />);
    await userEvent.click(await screen.findByRole('button', { name: 'Accept offer' }));
    expect(screen.getByRole('alertdialog')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(api.sent('POST /applications/app-1/accept-offer')).toHaveLength(0);
    expect(screen.getAllByText('Auto-approved').length).toBeGreaterThan(0);
  });

  it('AC-F1-29 confirming accept offer sends the request and reloads the case', async () => {
    let status: 'Auto-approved' | 'Offer accepted' = 'Auto-approved';
    const api = mockApi({
      'GET /applications/app-1': () => application({ status }),
      'GET /applications/app-1/history': history,
      'GET /applications/app-1/decision': approvedDecision,
      'POST /applications/app-1/accept-offer': () => ((status = 'Offer accepted'), application({ status })),
    });
    renderAs('loan_officer', <CaseView id="app-1" />);
    await userEvent.click(await screen.findByRole('button', { name: 'Accept offer' }));
    await userEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Accept offer' }));
    expect(await screen.findByText('Offer accepted', { selector: 'span' })).toBeInTheDocument();
    expect(api.sent('POST /applications/app-1/accept-offer')).toHaveLength(1);
  });

  it('AC-F1-29 prepare booking asks first and then sends', async () => {
    const api = base('Offer accepted', { 'POST /applications/app-1/booking': application({ status: 'Pending booking approval' }) });
    renderAs('loan_ops', <CaseView id="app-1" />);
    await userEvent.click(await screen.findByRole('button', { name: 'Prepare booking' }));
    expect(api.sent('POST /applications/app-1/booking')).toHaveLength(0);
    await userEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Prepare booking' }));
    await vi.waitFor(() => expect(api.sent('POST /applications/app-1/booking')).toHaveLength(1));
  });

  it('AC-F1-29 approve booking asks first, then sends with an Idempotency-Key', async () => {
    const api = base('Pending booking approval', { 'POST /applications/app-1/booking/approve': application({ status: 'Booked' }) });
    renderAs('loan_ops_supervisor', <CaseView id="app-1" />);
    await userEvent.click(await screen.findByRole('button', { name: 'Approve booking' }));
    expect(api.sent('POST /applications/app-1/booking/approve')).toHaveLength(0);
    await userEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Approve booking' }));
    await vi.waitFor(() => expect(api.sent('POST /applications/app-1/booking/approve')).toHaveLength(1));
    expect(api.sent('POST /applications/app-1/booking/approve')[0].headers.get('Idempotency-Key')).toMatch(/\S{8,}/);
  });

  it('AC-F1-30 the maker-checker refusal is shown as its detail, not raw JSON, and the status stays', async () => {
    base('Pending booking approval', {
      'POST /applications/app-1/booking/approve': fail(403, problem(403, 'The person who prepared a booking cannot approve it.')),
    });
    renderAs('loan_ops_supervisor', <CaseView id="app-1" />);
    await userEvent.click(await screen.findByRole('button', { name: 'Approve booking' }));
    await userEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Approve booking' }));
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('The person who prepared a booking cannot approve it.');
    expect(alert.textContent).not.toMatch(/[{}"]|status|instance/);
    expect(screen.getAllByText('Pending booking approval').length).toBeGreaterThan(0);
  });

  it('AC-F1-30 an error without a detail shows a plain fallback, never raw JSON or a stack', () => {
    const e = toApiError(500, '<html>boom at Object.<anonymous> (x.js:1:1)</html>');
    expect(e.message).toBe('Something went wrong. Try again.');
    expect(toApiError(403, problem(403, 'Not allowed')).message).toBe('Not allowed');
  });

  it('shows the loan account number, the schedule table and the disbursement once Booked, labelled simulated', async () => {
    base('Booked', { 'GET /applications/app-1/loan': loan });
    renderAs('loan_ops', <CaseView id="app-1" />);
    expect(await screen.findByText('LN-0000001')).toBeInTheDocument();
    const table = screen.getByRole('table', { name: /repayment schedule/i });
    expect(within(table).getAllByRole('row')).toHaveLength(3);
    expect(within(table).getAllByText('PHP 7,061.02')).toHaveLength(2);
    expect(screen.getByText('PHP 169,464.49')).toBeInTheDocument();
    expect(screen.getByText(/PHP 150,000.00, Disbursed/)).toBeInTheDocument();
    expect(screen.getAllByText('Simulated').length).toBeGreaterThan(1);
  });

  it('shows an unreadable-case error as the API detail', async () => {
    mockApi({ 'GET /applications/app-1': fail(403, problem(403, 'You cannot open this case.')) , 'GET /applications/app-1/history': [], 'GET /applications/app-1/decision': fail(403, {}) });
    renderAs('loan_ops', <CaseView id="app-1" />);
    expect(await screen.findByRole('alert')).toHaveTextContent('You cannot open this case.');
    expect(h1s()).toHaveLength(1);
  });
});

describe('booking queue', () => {
  const queue = [
    application({ id: 'a1', status: 'Offer accepted' }),
    application({ id: 'a2', status: 'Pending booking approval', applicantName: 'Joel Cruz' }),
    application({ id: 'a3', status: 'Booked', applicantName: 'Lia Gomez' }),
  ];

  it('AC-F1-30 groups cases by status, with one h1, and gives loan ops only the prepare action', async () => {
    mockApi({ 'GET /applications': queue });
    renderAs('loan_ops', <BookingQueue />);
    expect(await screen.findByRole('heading', { level: 2, name: 'Ready to prepare' })).toBeInTheDocument();
    expect(h1s()).toHaveLength(1);
    expect(screen.getByRole('button', { name: 'Prepare booking' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Approve booking' })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Lia Gomez' })).toHaveAttribute('href', '/applications/a3');
  });

  it('AC-F1-30 the supervisor can approve, and a refusal is shown as a readable message', async () => {
    mockApi({
      'GET /applications': queue,
      'POST /applications/a2/booking/approve': fail(403, problem(403, 'The preparer cannot approve this booking.')),
    });
    renderAs('loan_ops_supervisor', <BookingQueue />);
    const row = (await screen.findByText('Joel Cruz')).closest('li') as HTMLElement;
    await userEvent.click(within(row).getByRole('button', { name: 'Approve booking' }));
    await userEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Approve booking' }));
    expect(await within(row).findByRole('alert')).toHaveTextContent('The preparer cannot approve this booking.');
  });

  it('prepare then reload: the queue is read again after the action', async () => {
    const api = mockApi({
      'GET /applications': queue,
      'POST /applications/a1/booking': application({ id: 'a1', status: 'Pending booking approval' }),
    });
    renderAs('loan_ops', <BookingQueue />);
    await userEvent.click(await screen.findByRole('button', { name: 'Prepare booking' }));
    await userEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Prepare booking' }));
    // The queue reads one status-filtered page per group, so each group is read twice: on load and after the action.
    await vi.waitFor(() => {
      for (const key of ['GET /applications?status=Offer%20accepted', 'GET /applications?status=Pending%20booking%20approval', 'GET /applications?status=Booked']) {
        expect(api.sent(key).length).toBe(2);
      }
    });
  });
});

describe('S15a the supervisor does not prepare a booking', () => {
  const open = (status: 'Offer accepted' | 'Pending booking approval') =>
    mockApi({ 'GET /applications/app-1': application({ status }), 'GET /applications/app-1/history': [], 'GET /applications/app-1/decision': approvedDecision });

  it('AC-S15A-14 the case page at Offer accepted has Prepare booking for loan ops and none for the supervisor', async () => {
    open('Offer accepted');
    const ops = renderAs('loan_ops', <CaseView id="app-1" />);
    expect(await screen.findByRole('button', { name: 'Prepare booking' })).toBeInTheDocument();
    ops.unmount();
    renderAs('loan_ops_supervisor', <CaseView id="app-1" />);
    await screen.findAllByText('Offer accepted');
    expect(screen.queryByRole('button', { name: 'Prepare booking' })).not.toBeInTheDocument();
  });

  it('AC-S15A-14 the supervisor still sees Approve booking on a pending booking', async () => {
    open('Pending booking approval');
    renderAs('loan_ops_supervisor', <CaseView id="app-1" />);
    expect(await screen.findByRole('button', { name: 'Approve booking' })).toBeInTheDocument();
  });
});
