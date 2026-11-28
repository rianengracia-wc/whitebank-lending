/** The seeded, versioned rule set (v1): knockouts, scorecard, bands and reason codes. */
export interface Threshold {
  lt?: number;
  lte?: number;
  gte?: number;
  points: number;
}

export interface ReasonCodeText {
  staffText: string;
  borrowerText: string;
}

export interface RuleSetConfig {
  version: string;
  scorecardVersion: string;
  termsVersion: string;
  knockouts: {
    minAge: number;
    maxAge: number;
    /** Monthly obligations divided by monthly income; a value above this declines. */
    maxDebtToIncome: number;
  };
  scorecard: {
    base: number;
    bureauFile: { full: number; thin: number; none: number };
    /** First entry whose bounds contain the value wins; the last entry has no bound. */
    delinquencies12m: Threshold[];
    debtToIncome: Threshold[];
    creditHistoryYears: Threshold[];
    employmentYears: Threshold[];
    grades: { min: number; grade: string }[];
  };
  bands: {
    approveMin: number;
    referMin: number;
    /** An amount above this refers even in the approve band (inclusive limit). */
    maxAutoAmount: string;
  };
  reasonCodes: Record<string, ReasonCodeText>;
}
