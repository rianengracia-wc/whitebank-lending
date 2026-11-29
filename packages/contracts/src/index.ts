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

/** One delinquent loan in the daily feed. `source` names where the loan came from (S8a: `seed`), so a second source can be added later. */
export interface DelinquentLoan extends Simulated {
  accountNumber: string;
  borrowerName: string;
  daysPastDue: number;
  overdueAmount: string;
  outstandingBalance: string;
  source: string;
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

export const BUREAU_PORT = Symbol('BUREAU_PORT');
export const KYC_AML_PORT = Symbol('KYC_AML_PORT');
export const CORE_PORT = Symbol('CORE_PORT');
export const DISBURSEMENT_PORT = Symbol('DISBURSEMENT_PORT');
export const DELINQUENCY_FEED_PORT = Symbol('DELINQUENCY_FEED_PORT');

export * from './errors';
export * from './validators';
