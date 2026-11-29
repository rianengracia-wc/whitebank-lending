/** Everything the pure decision function needs; stored as the decision record's inputs snapshot. */
export interface DecisionInputs {
  application: { amount: string; tenorMonths: number };
  customer: { dateOfBirth: string; monthlyIncome: string; employmentYears: number };
  bureau: {
    file: 'full' | 'thin' | 'none';
    monthlyObligations: string;
    existingDefault: boolean;
    delinquencies12m: number;
    creditHistoryYears: number;
  };
  kyc: { sanctionsHit: boolean };
  /** The date used to compute the age, kept so a replay gives the same answer. */
  asOf: string;
}

export type DecisionOutcome = 'auto_approve' | 'refer' | 'decline';
export type DecisionBand = 'approve' | 'refer' | 'decline';

export interface RuleResult {
  rule: 'age' | 'sanctions' | 'existing_default' | 'debt_to_income';
  passed: boolean;
  detail?: string;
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
