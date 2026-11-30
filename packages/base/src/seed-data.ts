import { DEFAULT_TENANT_SETTINGS, type ChecklistItem, type CollectionsConfig, type DocumentType, type RuleSetConfig, type Role, type TenantSettingsDto } from '@whitebank/core';

/** Synthetic seed data only. Fixed ids so tests and docs can refer to them. */
export const TENANT_ID = 'bank-1';

export const SEED_IDS = {
  product: '1a000000-0000-4000-8000-000000000001',
  ruleSetV1: '1b000000-0000-4000-8000-000000000001',
  ruleSetV2: '1b000000-0000-4000-8000-000000000002',
  paolo: '1c000000-0000-4000-8000-000000000001',
  rina: '1c000000-0000-4000-8000-000000000002',
  marco: '1c000000-0000-4000-8000-000000000003',
  ella: '1c000000-0000-4000-8000-000000000004',
  diane: '1c000000-0000-4000-8000-000000000005',
  carlos: '1c000000-0000-4000-8000-000000000007',
  demo: '1c000000-0000-4000-8000-000000000006',
  celia: '1c000000-0000-4000-8000-000000000008',
  leo: '1c000000-0000-4000-8000-000000000009',
  // S8a ids use the 0000000000c_ range so parallel slices cannot collide.
  jun: '1c000000-0000-4000-8000-0000000000c1',
  mariaApplicant: '1d000000-0000-4000-8000-000000000001',
  mariaCustomer: '1e000000-0000-4000-8000-000000000001',
  joelApplicant: '1d000000-0000-4000-8000-000000000002',
  ramonApplicant: '1d000000-0000-4000-8000-000000000003',
} as const;

/** The demo password for every seeded user. It is synthetic and documented; there is no single sign-on. */
export const DEMO_PASSWORD = 'Demo#2026';

export const SEED_USERS: { id: string; username: string; fullName: string; role: Role }[] = [
  { id: SEED_IDS.paolo, username: 'paolo', fullName: 'Paolo Tan', role: 'loan_officer' },
  { id: SEED_IDS.rina, username: 'rina', fullName: 'Rina Aquino', role: 'approver' },
  { id: SEED_IDS.marco, username: 'marco', fullName: 'Marco Bautista', role: 'loan_ops' },
  { id: SEED_IDS.ella, username: 'ella', fullName: 'Ella Reyes', role: 'loan_ops_supervisor' },
  // S3b: a second approver with a low limit, so an escalation can be shown with the seed (AC-S3B-01).
  { id: SEED_IDS.carlos, username: 'carlos', fullName: 'Carlos Mendoza', role: 'approver' },
  // S3: Compliance is read-only (A20); the demo operator only drives the simulator switches (A23, A40).
  { id: SEED_IDS.diane, username: 'diane', fullName: 'Diane Yu', role: 'compliance' },
  { id: SEED_IDS.demo, username: 'demo', fullName: 'Demo Operator', role: 'demo_operator' },
  // S9a: the maker-checker pair for rule sets (A-S9a-1); either drafts, the other approves.
  { id: SEED_IDS.celia, username: 'celia', fullName: 'Celia Ortiz', role: 'credit_risk_manager' },
  { id: SEED_IDS.leo, username: 'leo', fullName: 'Leo Santiago', role: 'tenant_admin' },
  // S8a: the collector (PRD F7, Jun Ramos); works the collector queue only.
  { id: SEED_IDS.jun, username: 'jun', fullName: 'Jun Ramos', role: 'collections' },
];

/**
 * Collections configuration v1 (S8a, A-S8a-1 to A-S8a-3): buckets 1-30, 31-60, 61-90, 90+; contacts from 08:00 up to 19:00 in the
 * tenant time zone, at most 1 a day and 3 in a rolling 7 days; a promise within 30 days. Seeded and never edited.
 */
export const COLLECTIONS_CONFIG_V1: CollectionsConfig = {
  version: 'v1',
  bucketBounds: [30, 60, 90],
  contactRules: { startHour: 8, endHour: 19, maxPerDay: 1, maxPerWindow: 3, windowDays: 7 },
  promise: { maxDaysAhead: 30 },
};

/** Four SIMULATED delinquent loans, one per bucket, not linked to any F1, F2 or F6 application. Teresa Villanueva is the F7 persona. */
export const SIM_DELINQUENT_LOANS = [
  { id: '1f000000-0000-4000-8000-000000000001', accountNumber: 'SIM-D-0001', borrowerName: 'Gabriel Cruz', daysPastDue: 12, overdueAmount: '3250.00', outstandingBalance: '61500.00' },
  { id: '1f000000-0000-4000-8000-000000000002', accountNumber: 'SIM-D-0002', borrowerName: 'Teresa Villanueva', daysPastDue: 34, overdueAmount: '8400.50', outstandingBalance: '48000.00' },
  { id: '1f000000-0000-4000-8000-000000000003', accountNumber: 'SIM-D-0003', borrowerName: 'Lorna Dizon', daysPastDue: 75, overdueAmount: '21300.00', outstandingBalance: '92750.25' },
  { id: '1f000000-0000-4000-8000-000000000004', accountNumber: 'SIM-D-0004', borrowerName: 'Benedict Ocampo', daysPastDue: 120, overdueAmount: '45999.99', outstandingBalance: '150000.00' },
] as const;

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

/**
 * Rule set v2 (S2): v1 plus the referral triggers (thin file first, LND-DEC-006) and the per-approver authority limits,
 * which are pinned to each application with the rule set (ADR-003 R3). v1 stays seeded: applications pinned to it replay
 * exactly as before.
 */
export const RULESET_V2: RuleSetConfig = {
  ...RULESET_V1,
  version: 'v2',
  referral: { triggers: ['thin_file', 'amount_above_limit', 'grey_zone'] },
  authorityLimits: { [SEED_IDS.rina]: '1000000.00', [SEED_IDS.carlos]: '100000.00' },
  offerValidityDays: 7,
  reasonCodes: {
    ...RULESET_V1.reasonCodes,
    RF_THIN_FILE: {
      staffText: 'The bureau file is thin, so the score cannot be relied on alone',
      borrowerText: 'Your application needs a further review by our team.',
    },
  },
};

/** The reasons a loan officer or approver may give for departing from the automated outcome (A31, A36). */
export const OVERRIDE_REASONS: { code: string; label: string }[] = [
  { code: 'OV_MITIGATING_FACTORS', label: 'Mitigating factors outweigh the thin file' },
  { code: 'OV_RELATIONSHIP', label: 'Established relationship with the bank' },
  { code: 'OV_POLICY_EXCEPTION', label: 'Policy exception' },
  { code: 'OV_DATA_CORRECTION', label: 'The data on file is being corrected' },
  { code: 'OV_OTHER', label: 'Other (explain in the rationale)' },
];

/** The WhiteBank tenant settings, version 1: the default theme and formats (LND-PLT-003). */
export const WHITEBANK_TENANT_SETTINGS: TenantSettingsDto = { ...DEFAULT_TENANT_SETTINGS };

/** Terms version F1 records on every consent; the seeded texts below belong to it (S10b). */
export const CONSENT_TEXT_VERSION = 'v3.2';

/** Simulated sample consent texts, one per type for v3.2. Not legal wording (LND-CMP-001, assumption in docs/assumptions.md). */
export const CONSENT_TEXTS: { type: string; text: string }[] = [
  { type: 'credit_check', text: 'SIMULATED SAMPLE TEXT. I allow the bank to check my credit history with a credit bureau to assess this loan application.' },
  { type: 'data_processing', text: 'SIMULATED SAMPLE TEXT. I allow the bank to collect and use my personal data to process this loan application and to manage the loan.' },
  { type: 'terms', text: 'SIMULATED SAMPLE TEXT. I have read and accept the loan terms and conditions that apply to this application.' },
  { type: 'marketing', text: 'SIMULATED SAMPLE TEXT. I allow the bank to send me offers about other products and services.' },
  { type: 'data_sharing', text: 'SIMULATED SAMPLE TEXT. I allow the bank to share my data with its partners for the purposes stated in the privacy notice.' },
];

/** S5a: the Personal loan's document checklist v1 (LND-PC-004). Amount and employment conditions only (assumption A-docs). */
export const DOCUMENT_CHECKLIST_V1: { version: string; items: ChecklistItem[] } = {
  version: 'v1',
  items: [
    { documentType: 'valid_id', label: 'Valid ID', condition: { kind: 'always' } },
    { documentType: 'proof_of_income', label: 'Proof of income', condition: { kind: 'always' } },
    { documentType: 'bank_statement', label: 'Bank statement', condition: { kind: 'amount_above', amount: '150000.00' } },
    { documentType: 'employment_certificate', label: 'Employment certificate', condition: { kind: 'employment_years_below', years: 1 } },
  ],
};

/** How long a stored version must be kept, in years per document type; synthetic values (LND-DOC-006). */
export const DOCUMENT_RETENTION_YEARS: Record<DocumentType, number> = {
  valid_id: 5,
  proof_of_income: 5,
  bank_statement: 5,
  employment_certificate: 5,
  other: 3,
};

/**
 * S9c: the SIMULATED Philippine holiday calendar, version 1, for 2026 and 2027 (LND-PLT-005). An illustrative list of the
 * national holidays from Proclamations 1006 (2026) and 1427 (2027) as reported in the press, not an official proclamation:
 * the Islamic holidays are set by separate proclamations and left out, local holidays are not listed, and the sources
 * disagree on which of 1 and 2 November 2027 is listed, so both are. A year outside the list uses weekends only.
 */
export const HOLIDAY_CALENDAR_VERSION = 1;
export const HOLIDAYS_V1: { date: string; name: string; kind: 'regular' | 'special_non_working' }[] = [
  ...[
    ['2026-01-01', "New Year's Day", 'regular'],
    ['2026-02-17', 'Chinese New Year', 'special_non_working'],
    ['2026-04-02', 'Maundy Thursday', 'regular'],
    ['2026-04-03', 'Good Friday', 'regular'],
    ['2026-04-04', 'Black Saturday', 'special_non_working'],
    ['2026-04-09', 'Araw ng Kagitingan', 'regular'],
    ['2026-05-01', 'Labor Day', 'regular'],
    ['2026-06-12', 'Independence Day', 'regular'],
    ['2026-08-21', 'Ninoy Aquino Day', 'special_non_working'],
    ['2026-08-31', 'National Heroes Day', 'regular'],
    ['2026-11-01', "All Saints' Day", 'special_non_working'],
    ['2026-11-02', "All Souls' Day", 'special_non_working'],
    ['2026-11-30', 'Bonifacio Day', 'regular'],
    ['2026-12-08', 'Feast of the Immaculate Conception', 'special_non_working'],
    ['2026-12-24', 'Christmas Eve', 'special_non_working'],
    ['2026-12-25', 'Christmas Day', 'regular'],
    ['2026-12-30', 'Rizal Day', 'regular'],
    ['2026-12-31', "New Year's Eve", 'special_non_working'],
    ['2027-01-01', "New Year's Day", 'regular'],
    ['2027-02-06', 'Chinese New Year', 'special_non_working'],
    ['2027-03-25', 'Maundy Thursday', 'regular'],
    ['2027-03-26', 'Good Friday', 'regular'],
    ['2027-03-27', 'Black Saturday', 'special_non_working'],
    ['2027-04-09', 'Araw ng Kagitingan', 'regular'],
    ['2027-05-01', 'Labor Day', 'regular'],
    ['2027-06-12', 'Independence Day', 'regular'],
    ['2027-08-21', 'Ninoy Aquino Day', 'special_non_working'],
    ['2027-08-30', 'National Heroes Day', 'regular'],
    ['2027-11-01', "All Saints' Day", 'special_non_working'],
    ['2027-11-02', "All Souls' Day", 'special_non_working'],
    ['2027-11-30', 'Bonifacio Day', 'regular'],
    ['2027-12-08', 'Feast of the Immaculate Conception', 'special_non_working'],
    ['2027-12-24', 'Christmas Eve', 'special_non_working'],
    ['2027-12-25', 'Christmas Day', 'regular'],
    ['2027-12-30', 'Rizal Day', 'regular'],
    ['2027-12-31', "New Year's Eve", 'special_non_working'],
  ].map(([date, name, kind]) => ({ date, name, kind }) as { date: string; name: string; kind: 'regular' | 'special_non_working' }),
];
