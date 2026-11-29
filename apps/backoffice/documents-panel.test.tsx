import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { DocumentGroupDto, DocumentStatus, DocumentType, DocumentVersionDto, DocumentsViewDto, Role } from '@whitebank/core/shared';

vi.mock('next/navigation', async () => {
  const s = await import('./test-support');
  return { useRouter: () => s.router, usePathname: () => s.nav.pathname, useSearchParams: () => new URLSearchParams() };
});

import { DocumentsPanel } from './components/documents-panel';
import { fail, mockApi, problem, renderAs } from './test-support';

beforeEach(() => vi.clearAllMocks());

const DOCS = '/applications/app-1/documents';

const version = (over: Partial<DocumentVersionDto> = {}): DocumentVersionDto => ({
  id: 'v1', documentType: 'valid_id', version: 1, fileName: 'id.pdf', mediaType: 'application/pdf', sizeBytes: 2048, sha256: 'a'.repeat(64),
  scanVerdict: 'clean', scanSimulated: true, uploadedByName: 'Paolo Tan', createdAt: '2026-11-28T01:00:00.000Z', retainUntil: '2031-11-28T01:00:00.000Z',
  review: null, ...over,
});

const group = (documentType: DocumentType, label: string, status: DocumentStatus, versions: DocumentVersionDto[] = [], required = true): DocumentGroupDto => ({
  documentType, label, required, status, versions,
});

const view = (over: Partial<DocumentsViewDto> = {}): DocumentsViewDto => ({
  checklistVersion: 'v1',
  required: [group('valid_id', 'Valid ID', 'missing'), group('proof_of_income', 'Proof of income', 'missing')],
  additional: [],
  verified: 0,
  total: 2,
  ...over,
});

const pdf = () => {
  const bytes = new Uint8Array([37, 80, 68, 70]); // "%PDF"
  const file = new File([bytes], 'id.pdf', { type: 'application/pdf' });
  // jsdom's File may lack arrayBuffer.
  Object.defineProperty(file, 'arrayBuffer', { value: async () => bytes.buffer });
  return file;
};

const openPanel = () => userEvent.click(screen.getByText('Checklist and files'));
const row = (name: string) => within(screen.getByRole('group', { name }));

describe('documents panel', () => {
  it('AC-S5A-22 does not fetch while closed, then loads the checklist once opened', async () => {
    const api = mockApi({ [`GET ${DOCS}`]: view() });
    renderAs('loan_officer', <DocumentsPanel applicationId="app-1" applicantName="Maria Santos" />);
    expect(api.sent(`GET ${DOCS}`)).toHaveLength(0);
    await openPanel();
    expect(await screen.findByText('0 of 2 verified')).toBeInTheDocument();
    expect(screen.getByText('Checklist v1')).toBeInTheDocument();
    expect(api.sent(`GET ${DOCS}`)).toHaveLength(1);
  });

  it.each<Role>(['compliance', 'demo_operator'])('AC-S5A-22 shows nothing and never fetches for %s', async (role) => {
    const api = mockApi({ [`GET ${DOCS}`]: view() });
    const { container } = renderAs(role, <DocumentsPanel applicationId="app-1" applicantName="Maria Santos" />);
    expect(container).toBeEmptyDOMElement();
    expect(screen.queryByText('Documents')).not.toBeInTheDocument();
    expect(api.sent(`GET ${DOCS}`)).toHaveLength(0);
  });

  it('AC-S5A-22 the officer uploads a file and verifies it: Missing, Received, Verified', async () => {
    let current = view();
    const received = version();
    const api = mockApi({
      [`GET ${DOCS}`]: () => current,
      [`POST ${DOCS}`]: () => {
        current = view({ required: [group('valid_id', 'Valid ID', 'received', [received]), current.required[1]!] });
        return received;
      },
      [`POST ${DOCS}/v1/review`]: () => {
        const verified = version({ review: { decision: 'verified', reason: null, reviewerName: 'Paolo Tan', createdAt: '2026-11-28T02:00:00.000Z' } });
        current = view({ required: [group('valid_id', 'Valid ID', 'verified', [verified]), current.required[1]!], verified: 1 });
        return verified;
      },
    });
    renderAs('loan_officer', <DocumentsPanel applicationId="app-1" applicantName="Maria Santos" />);
    await openPanel();
    expect(await row('Valid ID').findByText('Missing')).toBeInTheDocument();
    expect(screen.getByText('A virus scan (simulated) runs before the file is saved.')).toBeInTheDocument();
    expect(screen.getByText('PDF, JPG or PNG, up to 5 MB')).toBeInTheDocument();

    await userEvent.selectOptions(screen.getByLabelText('Document type'), 'valid_id');
    await userEvent.upload(screen.getByLabelText('Choose file'), pdf());
    await userEvent.click(screen.getByRole('button', { name: 'Upload' }));

    expect(await row('Valid ID').findByText('Received')).toBeInTheDocument();
    const body = JSON.parse(String(api.sent(`POST ${DOCS}`)[0]!.init!.body));
    expect(body).toEqual({ documentType: 'valid_id', fileName: 'id.pdf', contentBase64: 'JVBERg==' });
    expect(screen.getByText(/^Valid ID is now Received/)).toBeInTheDocument();
    expect(row('Valid ID').getAllByText('Simulated').length).toBeGreaterThan(0);
    expect(row('Valid ID').getAllByText(/^Keep until /).length).toBeGreaterThan(0);

    await userEvent.click(screen.getByRole('button', { name: 'Verify Valid ID version 1' }));
    expect(await row('Valid ID').findByText('Verified')).toBeInTheDocument();
    expect(JSON.parse(String(api.sent(`POST ${DOCS}/v1/review`)[0]!.init!.body))).toEqual({ decision: 'verified' });
    expect(await screen.findByText('1 of 2 verified')).toBeInTheDocument();
    expect(screen.getByText(/^Valid ID is now Verified/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Verify Valid ID/ })).not.toBeInTheDocument();
  });

  it('AC-S5A-22 reject needs a reason of 10 characters and repeats applicant, document and version', async () => {
    const received = version();
    const api = mockApi({
      [`GET ${DOCS}`]: view({ required: [group('valid_id', 'Valid ID', 'received', [received])], total: 1 }),
      [`POST ${DOCS}/v1/review`]: received,
    });
    renderAs('loan_officer', <DocumentsPanel applicationId="app-1" applicantName="Maria Santos" />);
    await openPanel();
    await userEvent.click(await screen.findByRole('button', { name: 'Reject Valid ID version 1' }));

    const dialog = await screen.findByRole('alertdialog');
    expect(within(dialog).getByText('Reject this document?')).toBeInTheDocument();
    expect(within(dialog).getByText('Maria Santos')).toBeInTheDocument();
    expect(within(dialog).getByText('Valid ID')).toBeInTheDocument();
    expect(within(dialog).getByText('Version 1')).toBeInTheDocument();
    const confirm = within(dialog).getByRole('button', { name: 'Reject document' });
    expect(confirm).toBeDisabled();

    await userEvent.type(within(dialog).getByLabelText('Reason (required)'), 'too blurr');
    expect(confirm).toBeDisabled();
    expect(within(dialog).getByText(/Give a reason of at least 10 characters\. 9 characters\./)).toBeInTheDocument();

    await userEvent.type(within(dialog).getByLabelText('Reason (required)'), 'y');
    expect(confirm).toBeEnabled();
    await userEvent.click(confirm);
    expect(api.sent(`POST ${DOCS}/v1/review`)).toHaveLength(1);
    expect(JSON.parse(String(api.sent(`POST ${DOCS}/v1/review`)[0]!.init!.body))).toEqual({ decision: 'rejected', reason: 'too blurry' });
  });

  it('AC-S5A-22 loan ops sees the checklist and Download, without upload, verify or reject', async () => {
    mockApi({ [`GET ${DOCS}`]: view({ required: [group('valid_id', 'Valid ID', 'received', [version()])], total: 1 }) });
    renderAs('loan_ops', <DocumentsPanel applicationId="app-1" applicantName="Maria Santos" />);
    await openPanel();
    expect(await screen.findByText('0 of 1 verified')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Download Valid ID version 1' })).toBeInTheDocument();
    expect(screen.queryByLabelText('Choose file')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Upload/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Verify/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Reject/ })).not.toBeInTheDocument();
  });

  it('AC-S5A-22 a Missing row starts its own upload, the type defaults to the first outstanding document, and a file row offers Download', async () => {
    mockApi({
      [`GET ${DOCS}`]: view({
        required: [group('valid_id', 'Valid ID', 'verified', [version({ review: { decision: 'verified', reason: null, reviewerName: 'Paolo Tan', createdAt: '2026-11-28T02:00:00.000Z' } })]), group('proof_of_income', 'Proof of income', 'missing'), group('bank_statement', 'Bank statement', 'missing')],
        total: 3,
      }),
    });
    renderAs('loan_officer', <DocumentsPanel applicationId="app-1" applicantName="Maria Santos" />);
    await openPanel();
    expect(await screen.findByText('0 of 3 verified')).toBeInTheDocument();
    // the type follows what is outstanding, not always Valid ID
    expect(screen.getByLabelText('Document type')).toHaveValue('proof_of_income');
    expect(row('Valid ID').getByRole('button', { name: 'Download latest Valid ID (version 1)' })).toBeInTheDocument();
    await userEvent.click(row('Bank statement').getByRole('button', { name: 'Upload Bank statement' }));
    expect(screen.getByLabelText('Document type')).toHaveValue('bank_statement');
  });

  it('AC-S5A-22 a decision can be corrected on the same version, and the loaded summary rides on the disclosure label', async () => {
    const verified = version({ review: { decision: 'verified', reason: null, reviewerName: 'Paolo Tan', createdAt: '2026-11-28T02:00:00.000Z' } });
    mockApi({ [`GET ${DOCS}`]: view({ required: [group('valid_id', 'Valid ID', 'verified', [verified])], verified: 1, total: 1 }) });
    renderAs('loan_officer', <DocumentsPanel applicationId="app-1" applicantName="Maria Santos" />);
    expect(screen.getByText('Checklist and files')).toBeInTheDocument(); // never opened: no data, no summary
    await openPanel();
    expect(await screen.findByText('Checklist and files, 1 of 1 verified')).toBeInTheDocument();
    expect(row('Valid ID').queryByRole('button', { name: /^Verify/ })).not.toBeInTheDocument();
    expect(row('Valid ID').getByRole('button', { name: 'Reject Valid ID version 1' })).toBeInTheDocument();
  });

  it('AC-S5A-22 shows the API message above the upload card when a file is refused (422)', async () => {
    const api = mockApi({
      [`GET ${DOCS}`]: view(),
      [`POST ${DOCS}`]: fail(422, problem(422, 'This file is not a PDF, JPG or PNG.')),
    });
    renderAs('loan_officer', <DocumentsPanel applicationId="app-1" applicantName="Maria Santos" />);
    await openPanel();
    await userEvent.upload(await screen.findByLabelText('Choose file'), pdf());
    await userEvent.click(screen.getByRole('button', { name: 'Upload' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('This file is not a PDF, JPG or PNG.');
    expect(api.sent(`POST ${DOCS}`)).toHaveLength(1);
    expect(await row('Valid ID').findByText('Missing')).toBeInTheDocument();
  });

  it('AC-S5A-22 offers Try again when the list cannot load', async () => {
    mockApi({ [`GET ${DOCS}`]: fail(500, problem(500, 'Documents unavailable')) });
    renderAs('loan_officer', <DocumentsPanel applicationId="app-1" applicantName="Maria Santos" />);
    await openPanel();
    expect(await screen.findByText('Documents unavailable')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /try again/i })).toBeInTheDocument();
  });

  it('AC-S5A-25 lists Additional documents with their actions and leaves them out of the summary', async () => {
    mockApi({
      [`GET ${DOCS}`]: view({
        required: [group('valid_id', 'Valid ID', 'verified', [version()])],
        additional: [group('other', 'Other', 'received', [version({ id: 'v9', documentType: 'other', fileName: 'letter.pdf' })], false)],
        verified: 1,
        total: 1,
      }),
    });
    renderAs('loan_officer', <DocumentsPanel applicationId="app-1" applicantName="Maria Santos" />);
    await openPanel();
    expect(await screen.findByText('1 of 1 verified')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Additional documents' })).toBeInTheDocument();
    expect(row('Other').getByText('Received')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Verify Other version 1' })).toBeInTheDocument();
  });
});
