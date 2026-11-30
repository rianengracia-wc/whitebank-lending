/** Everything the pure decision function needs; stored as the decision record's inputs snapshot. */
export interface DecisionInputs {
  application: { amount: string; tenorMonths: number };
  customer: { dateOfBirth: string; monthlyIncome: string; employmentYears: number };
  /** Null when the bureau was not consulted (unavailable); never an empty file (AC-S3-04). */
  bureau: {
    file: 'full' | 'thin' | 'none';
    monthlyObligations: string;
    existingDefault: boolean;
    delinquencies12m: number;
    creditHistoryYears: number;
  } | null;
  /** Null when KYC/AML was not consulted. */
  kyc: { sanctionsHit: boolean; relatedParty?: boolean } | null;
  /** The date used to compute the age, kept so a replay gives the same answer. */
  asOf: string;
}

export type DecisionOutcome = 'auto_approve' | 'refer' | 'decline';
export type DecisionBand = 'approve' | 'refer' | 'decline';

export interface RuleResult {
  rule: 'age' | 'sanctions' | 'existing_default' | 'debt_to_income';
  passed: boolean;
  detail?: string;
  /** False when the data the rule needs was not available; the rule is then neither passed nor failed. */
  evaluated?: false;
}

export interface FactorPoints {
  factor: string;
  value: string;
  points: number;
}

/** What a borrower is told when the reason code has no text of its own (an approver's decline with an override reason). */
export const GENERIC_DECLINE_TEXT = 'We are unable to approve your application at this time.';

export interface ReasonCodeEntry {
  code: string;
  staffText: string;
  borrowerText: string;
}

export interface DecisionResult {
  outcome: DecisionOutcome;
  /** Null when a knockout declined the application: no score is computed. */
  score: number | null;
  grade: string | null;
  band: DecisionBand | null;
  ruleResults: RuleResult[];
  factorPoints: FactorPoints[];
  reasonCodes: ReasonCodeEntry[];
}

/**
 * Reason codes owned by the code, not by a rule set: an unavailable service is a system outcome, not policy, so
 * no rule-set version is needed and a pinned v1 or v2 behaves the same (A42).
 */
export const SYSTEM_REASON_CODES = {
  RF_BUREAU_UNAVAILABLE: {
    staffText: 'The credit bureau was unavailable, so the application was referred without a score',
    borrowerText: 'Your application needs a further review by our team.',
  },
  RF_KYC_UNAVAILABLE: {
    staffText: 'KYC/AML screening was unavailable, so the application was referred',
    borrowerText: 'Your application needs a further review by our team.',
  },
  RF_RELATED_PARTY: {
    staffText: 'The applicant is a related party or insider, so the application is referred for review',
    borrowerText: 'Your application needs a further review by our team.',
  },
  /** Raised after the decision by an income check of a proof of income (S5b); never written into a decision record. */
  RF_INCOME_MISMATCH: {
    staffText: 'The income stated on the payslip differs from the declared income by more than 10%, so the application is referred',
    borrowerText: 'Your application needs a further review by our team.',
  },
} as const satisfies Record<string, { staffText: string; borrowerText: string }>;
