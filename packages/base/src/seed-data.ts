import type { RuleSetConfig, Role } from '@whitebank/core';

/** Synthetic seed data only. Fixed ids so tests and docs can refer to them. */
export const TENANT_ID = 'bank-1';

export const SEED_IDS = {
  product: '1a000000-0000-4000-8000-000000000001',
  ruleSetV1: '1b000000-0000-4000-8000-000000000001',
  paolo: '1c000000-0000-4000-8000-000000000001',
  rina: '1c000000-0000-4000-8000-000000000002',
  marco: '1c000000-0000-4000-8000-000000000003',
  ella: '1c000000-0000-4000-8000-000000000004',
  mariaApplicant: '1d000000-0000-4000-8000-000000000001',
  mariaCustomer: '1e000000-0000-4000-8000-000000000001',
} as const;

/** The demo password for every seeded user. It is synthetic and documented; there is no single sign-on. */
export const DEMO_PASSWORD = 'Demo#2026';

export const SEED_USERS: { id: string; username: string; fullName: string; role: Role }[] = [
  { id: SEED_IDS.paolo, username: 'paolo', fullName: 'Paolo Tan', role: 'loan_officer' },
  { id: SEED_IDS.rina, username: 'rina', fullName: 'Rina Aquino', role: 'approver' },
  { id: SEED_IDS.marco, username: 'marco', fullName: 'Marco Bautista', role: 'loan_ops' },
  { id: SEED_IDS.ella, username: 'ella', fullName: 'Ella Reyes', role: 'loan_ops_supervisor' },
];

export const PRODUCT = {
  code: 'PL',
  name: 'Personal loan',
  minAmount: '20000.00',
  maxAmount: '500000.00',
  minTenorMonths: 6,
  maxTenorMonths: 60,
  annualRate: '0.1200',
};

/** Maria Santos, F1: age 36 on 2026-11-28, income 90,000.00 (assumption A30). */
export const MARIA = {
  name: 'Maria Santos',
  dateOfBirth: '1990-03-14',
  monthlyIncome: '90000.00',
  employmentYears: 5,
};

const BORROWER_GENERIC = 'We are unable to approve this application based on our lending criteria.';

/** Rule set v1: knockouts, cold-start scorecard v1, bands and reason codes (assumptions A3, A29). */
export const RULESET_V1: RuleSetConfig = {
  version: 'v1',
  scorecardVersion: 'v1',
  termsVersion: 'v3.2',
  knockouts: { minAge: 21, maxAge: 65, maxDebtToIncome: 0.45 },
  scorecard: {
    base: 580,
    bureauFile: { full: 60, thin: -30, none: -60 },
    delinquencies12m: [{ lte: 0, points: 40 }, { lte: 1, points: 0 }, { points: -60 }],
    debtToIncome: [
      { lt: 0.2, points: 30 },
      { lte: 0.35, points: 10 },
      { lte: 0.45, points: -10 },
    ],
    creditHistoryYears: [{ gte: 5, points: 20 }, { gte: 2, points: 10 }, { points: 0 }],
    employmentYears: [{ gte: 3, points: 12 }, { gte: 1, points: 6 }, { points: 0 }],
    grades: [
      { min: 720, grade: 'A' },
      { min: 660, grade: 'B' },
      { min: 600, grade: 'C' },
      { min: 0, grade: 'D' },
    ],
  },
  bands: { approveMin: 700, referMin: 600, maxAutoAmount: '150000.00' },
  reasonCodes: {
    KO_AGE: { staffText: 'Applicant age is outside the allowed range', borrowerText: BORROWER_GENERIC },
    // The borrower text must not mention sanctions (assumption A24).
    KO_SANCTIONS: { staffText: 'Sanctions screening returned a hit', borrowerText: BORROWER_GENERIC },
    KO_DEFAULT: { staffText: 'Applicant has an existing default', borrowerText: BORROWER_GENERIC },
    KO_DTI: { staffText: 'Debt-to-income is above the cap', borrowerText: BORROWER_GENERIC },
    SC_LOW_SCORE: { staffText: 'Score is below the decline threshold', borrowerText: BORROWER_GENERIC },
    RF_GREY_ZONE: {
      staffText: 'Score is in the refer band',
      borrowerText: 'Your application needs a further review by our team.',
    },
    RF_AMOUNT_ABOVE_LIMIT: {
      staffText: 'Amount is above the maximum auto-approval amount',
      borrowerText: 'Your application needs a further review by our team.',
    },
  },
};
