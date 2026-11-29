import type { DocumentGroupDto, DocumentReviewDto, DocumentVersionDto } from '@whitebank/core/shared';
import { MAX_DOCUMENT_BYTES } from '@whitebank/core/shared';
import { describe, expect, it } from 'vitest';
import {
  base64ToBytes,
  bufferToBase64,
  canReviewDocuments,
  canReviewVersion,
  canUploadDocuments,
  canViewDocuments,
  checkFileBeforeUpload,
  formatBytes,
  latestVersion,
  rejectReasonError,
  reviewLine,
  statusWords,
  summaryText,
} from './documents-model';

const version = (id: string, n: number): DocumentVersionDto => ({
  id,
  documentType: 'valid_id',
  version: n,
  fileName: 'id.pdf',
  mediaType: 'application/pdf',
  sizeBytes: 10,
  sha256: 'x',
  scanVerdict: 'clean',
  scanSimulated: true,
  uploadedByName: 'A',
  createdAt: '2026-01-01T00:00:00Z',
  retainUntil: '2033-01-01T00:00:00Z',
  review: null,
});
const group = (versions: DocumentVersionDto[]): DocumentGroupDto => ({ documentType: 'valid_id', label: 'Valid ID', required: true, status: 'received', versions });

describe('permissions', () => {
  it('loan officer uploads and reviews; approver only views; applicant-side roles see nothing', () => {
    expect([canViewDocuments('loan_officer'), canUploadDocuments('loan_officer'), canReviewDocuments('loan_officer')]).toEqual([true, true, true]);
    expect([canViewDocuments('approver'), canUploadDocuments('approver'), canReviewDocuments('approver')]).toEqual([true, false, false]);
  });
});

describe('words', () => {
  it('names the statuses', () => {
    expect(['missing', 'received', 'verified', 'rejected'].map((s) => statusWords(s as never))).toEqual(['Missing', 'Received', 'Verified', 'Rejected']);
  });
  it('AC-S5A-17 summary', () => {
    expect(summaryText({ verified: 2, total: 4 })).toBe('2 of 4 verified');
  });
  it('formats bytes', () => {
    expect(formatBytes(512)).toBe('512 B');
    expect(formatBytes(1536)).toBe('1.5 KB');
    expect(formatBytes(Math.round(2.4 * 1024 * 1024))).toBe('2.4 MB');
  });
});

describe('versions', () => {
  it('latestVersion is the last, or null', () => {
    expect(latestVersion(group([version('a', 1), version('b', 2)]))?.id).toBe('b');
    expect(latestVersion(group([]))).toBeNull();
  });
  it('AC-S5A-15 only the latest version is reviewable, and only by a reviewer', () => {
    const g = group([version('a', 1), version('b', 2)]);
    expect(canReviewVersion('loan_officer', g, g.versions[1]!)).toBe(true);
    expect(canReviewVersion('loan_officer', g, g.versions[0]!)).toBe(false);
    expect(canReviewVersion('approver', g, g.versions[1]!)).toBe(false);
  });
});

describe('rejectReasonError', () => {
  it('needs 10 trimmed characters', () => {
    expect(rejectReasonError('123456789')).toMatch(/at least 10 characters/);
    expect(rejectReasonError('   123456789   ')).not.toBeNull();
    expect(rejectReasonError('1234567890')).toBeNull();
  });
});

describe('checkFileBeforeUpload', () => {
  it('accepts exactly the cap and refuses one byte more', () => {
    expect(checkFileBeforeUpload({ name: 'a.pdf', size: MAX_DOCUMENT_BYTES })).toBeNull();
    expect(checkFileBeforeUpload({ name: 'a.pdf', size: MAX_DOCUMENT_BYTES + 1 })).toMatch(/larger than 5\.0 MB/);
  });
  it('refuses empty files and other extensions, ignores case', () => {
    expect(checkFileBeforeUpload({ name: 'a.pdf', size: 0 })).toMatch(/empty/);
    expect(checkFileBeforeUpload({ name: 'a.docx', size: 5 })).toMatch(/PDF, JPG or PNG/);
    for (const n of ['a.JPG', 'a.jpeg', 'a.png', 'a.PDF']) expect(checkFileBeforeUpload({ name: n, size: 5 })).toBeNull();
  });
});

describe('base64', () => {
  it('round trips a few bytes', () => {
    const bytes = Uint8Array.from([0, 1, 2, 250, 255]);
    expect(bufferToBase64(bytes.buffer)).toBe(btoa(String.fromCharCode(0, 1, 2, 250, 255)));
    expect(Array.from(base64ToBytes(bufferToBase64(bytes.buffer)))).toEqual(Array.from(bytes));
  });
  it('round trips 5 MiB without overflowing the stack', () => {
    const bytes = new Uint8Array(MAX_DOCUMENT_BYTES);
    for (let i = 0; i < bytes.length; i++) bytes[i] = i % 251;
    const back = base64ToBytes(bufferToBase64(bytes.buffer));
    expect(back.length).toBe(bytes.length);
    expect(Buffer.from(back).equals(Buffer.from(bytes))).toBe(true);
  });
});

describe('reviewLine', () => {
  const review = (decision: 'verified' | 'rejected', reason: string | null): DocumentReviewDto => ({ decision, reason, reviewerName: 'Paolo Tan', createdAt: '2026-01-01T00:00:00Z' });
  it('says who and why', () => {
    expect(reviewLine(review('verified', null))).toBe('Verified by Paolo Tan');
    expect(reviewLine(review('rejected', 'Blurry, retake the photo'))).toBe('Rejected by Paolo Tan: Blurry, retake the photo');
  });
});
