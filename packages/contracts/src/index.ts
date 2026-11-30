/**
 * Ports to external systems (ADR-002). Feature modules reach the credit bureau, KYC/AML, core banking and
 * disbursement only through these interfaces. Every result says it is simulated; a real adapter would
 * return `simulated: false` through a new contract revision. All amounts are decimal strings (ADR-001).
 */

export interface Simulated {
  simulated: true;
}

export interface BureauResult extends Simulated {
  file: 'full' | 'thin' | 'none';
  monthlyObligations: string;
  existingDefault: boolean;
  delinquencies12m: number;
  creditHistoryYears: number;
  /** The raw simulated response, stored with the check result. */
  raw: unknown;
}

export interface KycAmlResult extends Simulated {
  kyc: 'pass' | 'fail';
  sanctionsHit: boolean;
  /** Related-party or insider applicant (LND-CMP-006); absent means false. */
  relatedParty?: boolean;
  fraud: 'low' | 'medium' | 'high';
  raw: unknown;
}

export interface CustomerRecord extends Simulated {
  customerId: string;
  name: string;
  /** ISO date, for example 1990-03-14. */
  dateOfBirth: string;
  monthlyIncome: string;
  employmentYears: number;
}

export interface ScheduleRow {
  number: number;
  instalment: string;
  interest: string;
  principal: string;
  balance: string;
}

export interface CreateLoanAccountRequest {
  idempotencyKey: string;
  applicationId: string;
  principal: string;
  tenorMonths: number;
  /** For example "0.1200" for 12.00% a year. */
  annualRate: string;
}

export interface LoanAccountResult extends Simulated {
  accountNumber: string;
  principal: string;
  tenorMonths: number;
  annualRate: string;
  schedule: ScheduleRow[];
  totalInterest: string;
  totalPaid: string;
  /** False when a repeated call returned the account created earlier. */
  created: boolean;
}

export interface DisburseRequest {
  idempotencyKey: string;
  applicationId: string;
  accountNumber: string;
  amount: string;
}

export interface DisbursementResult extends Simulated {
  disbursementId: string;
  accountNumber: string;
  amount: string;
  status: 'released';
  created: boolean;
}

export interface BureauPort {
  pull(customerId: string): Promise<BureauResult>;
}

export interface KycAmlPort {
  screen(customerId: string): Promise<KycAmlResult>;
}

export interface CorePort {
  getCustomer(customerId: string): Promise<CustomerRecord | null>;
  /**
   * Creates the loan account and the repayment schedule; idempotent on the key. The optional `context` is the
   * caller's unit of work (opaque here): a simulated core uses it to write inside the booking transaction,
   * a real adapter ignores it, so no database type leaks into this contract.
   */
  createLoanAccount(request: CreateLoanAccountRequest, context?: unknown): Promise<LoanAccountResult>;
}

export interface DisbursementPort {
  disburse(request: DisburseRequest, context?: unknown): Promise<DisbursementResult>;
}

/** An installment of a booked loan that the simulated core holds as missed (S8b). Money is a decimal string. */
export interface MissedInstallment {
  number: number;
  /** ISO date. */
  dueDate: string;
  amount: string;
}

/** One delinquent loan in the daily feed. `source` names where the loan came from (S8a: `seed`), so a second source can be added later. */
export interface DelinquentLoan extends Simulated {
  accountNumber: string;
  borrowerName: string;
  daysPastDue: number;
  overdueAmount: string;
  outstandingBalance: string;
  source: string;
  /** Only for loans booked through the core (source `booked`): the application that was booked and the installments marked missed. */
  applicationId?: string;
  missedInstallments?: MissedInstallment[];
}

export interface DelinquencyFeedResult extends Simulated {
  /** ISO date the feed is as of. */
  asOf: string;
  loans: DelinquentLoan[];
}

/** The daily delinquency feed from the core (LND-CLX-001). Simulated in the MVP. */
export interface DelinquencyFeedPort {
  getFeed(asOf: string): Promise<DelinquencyFeedResult>;
}

/** S5a: the virus scan is SIMULATED (a file containing the EICAR test string is infected); a real scanner returns `simulated: false` through a new contract revision. */
export interface VirusScanResult extends Simulated {
  verdict: 'clean' | 'infected';
  /** Names the threat when infected. */
  signature?: string;
}

export interface VirusScanPort {
  scan(content: Uint8Array): Promise<VirusScanResult>;
}

/**
 * S5b: the OCR is SIMULATED. It reads the stated monthly income of a proof of income; `null` means the file held no
 * readable figure. A real provider returns `simulated: false` through a new contract revision.
 */
export interface OcrResult extends Simulated {
  documentType: 'proof_of_income';
  /** Two decimals, no thousands separator; null when nothing readable was found. */
  statedMonthlyIncome: string | null;
}

export interface OcrRequest {
  documentType: 'proof_of_income';
  mediaType: string;
}

export interface OcrPort {
  extract(content: Uint8Array, request: OcrRequest): Promise<OcrResult>;
}

export interface PutObjectRequest {
  tenantId: string;
  applicationId: string;
  content: Uint8Array;
}

export interface StoredObject {
  /** Opaque and never derived from a file name. */
  storageKey: string;
  sha256: string;
  sizeBytes: number;
}

/**
 * Document bytes (LND-DOC-006). `put` always writes a new object and never overwrites. The optional `context` is the
 * caller's unit of work (opaque here): the database adapter writes inside it so the bytes commit with the version
 * row; an object-store adapter ignores it.
 */
export interface DocumentStoragePort {
  put(request: PutObjectRequest, context?: unknown): Promise<StoredObject>;
  get(storageKey: string, context?: unknown): Promise<Uint8Array>;
}

export const BUREAU_PORT = Symbol('BUREAU_PORT');
export const KYC_AML_PORT = Symbol('KYC_AML_PORT');
export const CORE_PORT = Symbol('CORE_PORT');
export const DISBURSEMENT_PORT = Symbol('DISBURSEMENT_PORT');
export const DELINQUENCY_FEED_PORT = Symbol('DELINQUENCY_FEED_PORT');
export const VIRUS_SCAN_PORT = Symbol('VIRUS_SCAN_PORT');
export const DOCUMENT_STORAGE_PORT = Symbol('DOCUMENT_STORAGE_PORT');
export const OCR_PORT = Symbol('OCR_PORT');

export * from './errors';
export * from './validators';
