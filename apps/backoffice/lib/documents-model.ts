import type { DocumentGroupDto, DocumentReviewDto, DocumentStatus, DocumentVersionDto, DocumentsViewDto, Role } from '@whitebank/core/shared';
import { DOCUMENT_STATUS_LABELS, MAX_DOCUMENT_BYTES, MIN_REJECT_REASON_LENGTH, can } from '@whitebank/core/shared';

/** What the Documents tab says and decides, as pure functions: tested without rendering. The components format dates. */

export const canViewDocuments = (role: Role): boolean => can(role, 'view_documents');
export const canUploadDocuments = (role: Role): boolean => can(role, 'upload_document');
export const canReviewDocuments = (role: Role): boolean => can(role, 'review_document');

export const statusWords = (status: DocumentStatus): string => DOCUMENT_STATUS_LABELS[status];

/** "2 of 4 verified" (AC-S5A-17). */
export const summaryText = (view: Pick<DocumentsViewDto, 'verified' | 'total'>): string => `${view.verified} of ${view.total} verified`;

export function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}

/** Versions are oldest first, so the latest is last. */
export const latestVersion = (group: Pick<DocumentGroupDto, 'versions'>): DocumentVersionDto | null => group.versions[group.versions.length - 1] ?? null;

/** Only the latest version of a group can be reviewed (AC-S5A-15). */
export function canReviewVersion(role: Role, group: Pick<DocumentGroupDto, 'versions'>, version: Pick<DocumentVersionDto, 'id'>): boolean {
  return canReviewDocuments(role) && latestVersion(group)?.id === version.id;
}

export function rejectReasonError(reason: string): string | null {
  return reason.trim().length >= MIN_REJECT_REASON_LENGTH ? null : `Give a reason of at least ${MIN_REJECT_REASON_LENGTH} characters.`;
}

const ALLOWED_EXTENSIONS = ['.pdf', '.jpg', '.jpeg', '.png'];

/** An early hint only; the API judges the content and is the authority. */
export function checkFileBeforeUpload(file: { name: string; size: number }): string | null {
  if (file.size === 0) return 'This file is empty.';
  if (file.size > MAX_DOCUMENT_BYTES) return `This file is larger than ${formatBytes(MAX_DOCUMENT_BYTES)}.`;
  const name = file.name.toLowerCase();
  if (!ALLOWED_EXTENSIONS.some((ext) => name.endsWith(ext))) return 'Upload a PDF, JPG or PNG file.';
  return null;
}

const CHUNK = 0x8000;

/** Chunked so a 5 MiB file does not overflow the call stack. */
export function bufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.length; i += CHUNK) binary += String.fromCharCode(...bytes.subarray(i, i + CHUNK));
  return btoa(binary);
}

export function base64ToBytes(text: string): Uint8Array {
  const binary = atob(text);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

/** "Verified by Paolo Tan" or "Rejected by Paolo Tan: reason"; the component adds the date. */
export function reviewLine(review: DocumentReviewDto): string {
  const who = `${review.decision === 'verified' ? 'Verified' : 'Rejected'} by ${review.reviewerName}`;
  return review.decision === 'rejected' && review.reason ? `${who}: ${review.reason}` : who;
}
