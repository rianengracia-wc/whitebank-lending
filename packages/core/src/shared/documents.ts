/** Case documents (S5a: LND-PC-004, LND-DOC-001, 003, 006). Shared by the API and the staff screen. */

export const DOCUMENT_TYPES = ['valid_id', 'proof_of_income', 'bank_statement', 'employment_certificate', 'other'] as const;
export type DocumentType = (typeof DOCUMENT_TYPES)[number];

export const DOCUMENT_TYPE_LABELS: Record<DocumentType, string> = {
  valid_id: 'Valid ID',
  proof_of_income: 'Proof of income',
  bank_statement: 'Bank statement',
  employment_certificate: 'Employment certificate',
  other: 'Other',
};

export const DOCUMENT_STATUSES = ['missing', 'received', 'verified', 'rejected'] as const;
export type DocumentStatus = (typeof DOCUMENT_STATUSES)[number];

export const DOCUMENT_STATUS_LABELS: Record<DocumentStatus, string> = {
  missing: 'Missing',
  received: 'Received',
  verified: 'Verified',
  rejected: 'Rejected',
};

/** Judged by the file's content signature, not its name or declared type (AC-S5A-05). */
export const DOCUMENT_MEDIA_TYPES = ['application/pdf', 'image/jpeg', 'image/png'] as const;
export type DocumentMediaType = (typeof DOCUMENT_MEDIA_TYPES)[number];

/** The decoded file may be this large; exactly this size is accepted (AC-S5A-05). */
export const MAX_DOCUMENT_BYTES = 5 * 1024 * 1024;
/** The base64 text of a file at the cap, with room for padding. */
export const MAX_DOCUMENT_BASE64_LENGTH = Math.ceil((MAX_DOCUMENT_BYTES * 4) / 3) + 8;

export const REVIEW_DECISIONS = ['verified', 'rejected'] as const;
export type ReviewDecision = (typeof REVIEW_DECISIONS)[number];
export const MIN_REJECT_REASON_LENGTH = 10;

/** A checklist row appears when its condition holds for the case (LND-PC-004). */
export type ChecklistCondition =
  | { kind: 'always' }
  /** The requested amount is above this decimal string. */
  | { kind: 'amount_above'; amount: string }
  /** The stored decision inputs show fewer years of employment than this. */
  | { kind: 'employment_years_below'; years: number };

export interface ChecklistItem {
  documentType: DocumentType;
  label: string;
  condition: ChecklistCondition;
}

export interface DocumentReviewDto {
  decision: ReviewDecision;
  reason: string | null;
  reviewerName: string;
  createdAt: string;
}

export const INCOME_CHECK_OUTCOMES = ['matches', 'mismatch', 'not_read', 'unavailable'] as const;
export type IncomeCheckOutcome = (typeof INCOME_CHECK_OUTCOMES)[number];

/** The SIMULATED OCR's reading of one proof of income version against the declared income (S5b, LND-DOC-002). */
export interface IncomeCheckDto {
  outcome: IncomeCheckOutcome;
  statedMonthlyIncome: string | null;
  declaredMonthlyIncome: string;
  /** Stated minus declared, signed, two decimals; null when nothing was read. */
  difference: string | null;
  tolerancePercent: number;
  simulated: true;
  checkedAt: string;
}

export interface DocumentVersionDto {
  id: string;
  documentType: DocumentType;
  version: number;
  fileName: string;
  mediaType: DocumentMediaType;
  sizeBytes: number;
  sha256: string;
  scanVerdict: 'clean';
  /** The virus scan is simulated (ADR-002 R4). */
  scanSimulated: true;
  uploadedByName: string;
  createdAt: string;
  retainUntil: string;
  /** The latest review of this version, if any. */
  review: DocumentReviewDto | null;
  /** Present only on a proof of income version that has been read (S5b). */
  incomeCheck?: IncomeCheckDto;
}

export interface DocumentGroupDto {
  documentType: DocumentType;
  label: string;
  required: boolean;
  status: DocumentStatus;
  /** Oldest first. */
  versions: DocumentVersionDto[];
}

export interface DocumentsViewDto {
  checklistVersion: string;
  /** One row per required document (AC-S5A-01). */
  required: DocumentGroupDto[];
  /** Other, and types the case does not require (AC-S5A-25); not counted in the summary. */
  additional: DocumentGroupDto[];
  verified: number;
  total: number;
}

export interface DocumentContentDto {
  contentBase64: string;
  sha256: string;
  mediaType: DocumentMediaType;
  fileName: string;
}
