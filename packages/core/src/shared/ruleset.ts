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

/** The referral triggers a rule set evaluates, in priority order (LND-DEC-006). */
export type ReferralTrigger = 'thin_file' | 'amount_above_limit' | 'grey_zone';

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
  /** Absent in v1: only the grey-zone band and the amount limit refer, exactly as before. */
  referral?: { triggers: ReferralTrigger[] };
  /** Approver user id to the largest amount she may approve (a decimal string). Pinned with the rule set (ADR-003 R3). */
  authorityLimits?: Record<string, string>;
  /** How many days an offer stays open for acceptance; absent means 7 (A55). Pinned with the rule-set version. */
  offerValidityDays?: number;
  reasonCodes: Record<string, ReasonCodeText>;
}

export const DEFAULT_OFFER_VALIDITY_DAYS = 7;

/** When an offer made at `from` stops being open: exactly the validity in days later. */
export function offerExpiry(config: Pick<RuleSetConfig, 'offerValidityDays'>, from: Date): Date {
  const days = config.offerValidityDays;
  // A value that is not a positive finite number would expire the offer at once or make an invalid date: use the default.
  return new Date(from.getTime() + (typeof days === 'number' && Number.isFinite(days) && days > 0 ? days : DEFAULT_OFFER_VALIDITY_DAYS) * 86_400_000);
}
