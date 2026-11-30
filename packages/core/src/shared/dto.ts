import type { ApplicationStatus, ConsentType } from './status';
import type { Role } from './roles';
import type { DecisionBand, DecisionOutcome, FactorPoints, ReasonCodeEntry, RuleResult } from './decision';

/** Response shapes shared by the API and the UI. Every amount is a decimal string. */
export interface LoginResponse {
  token: string;
  user: UserDto;
}

export interface UserDto {
  id: string;
  username: string;
  fullName: string;
  role: Role;
}

export interface ApplicantDto {
  id: string;
  name: string;
}

export interface ProductDto {
  id: string;
  code: string;
  name: string;
  minAmount: string;
  maxAmount: string;
  minTenorMonths: number;
  maxTenorMonths: number;
  annualRate: string;
}

export interface ConsentDto {
  type: ConsentType;
  grantedAt: string;
  termsVersion: string;
  channel: string;
}

export interface ApplicationDto {
  id: string;
  applicantId: string;
  applicantName: string;
  productId: string;
  amount: string;
  tenorMonths: number;
  annualRate: string;
  status: ApplicationStatus;
  ruleSetVersion: string;
  consents: ConsentDto[];
  createdAt: string;
  createdBy: string;
  offerAcceptedAt: string | null;
  offerAcceptedBy: string | null;
  /** The terms the borrower is offered; null until the case is approved or auto-approved. The request above never changes. */
  offer: OfferDto | null;
  /** Present for a referred case: why it was referred. */
  referral: ReferralDto | null;
  recommendation: RecommendationDto | null;
  approval: ApprovalDto | null;
  /** The signed-in approver's own limit; null for every other role (A34). */
  authorityLimit: string | null;
  /** True for a case escalated to Compliance: nobody can act on it (AC-S3-18). */
  readOnly: boolean;
  /** Present while the application is Booking failed. */
  bookingFailure: BookingFailureDto | null;
  /** Why and by whom a case was withdrawn, cancelled or expired; null while it is open. */
  closure: ClosureDto | null;
  simulated: boolean;
}

export interface ClosureDto {
  /** Withdrawn, Cancelled or Expired (the case status). */
  kind: 'Withdrawn' | 'Cancelled' | 'Expired';
  reason: string;
  /** The loan officer's name; null when the system expired the offer. */
  byName: string | null;
  at: string;
}

export interface BookingFailureDto {
  attempts: number;
  lastFailureReason: string;
  lastFailedAt: string;
  /** The idempotency key the retry reuses. */
  idempotencyKeyRef: string;
}

export interface OfferDto {
  amount: string;
  tenorMonths: number;
  annualRate: string;
  /** When the offer stops being open for acceptance; null on cases made before offers expired (A55). */
  expiresAt: string | null;
}

export interface ReferralDto {
  /** The first referral trigger, for example RF_THIN_FILE. */
  primaryTrigger: string | null;
  triggers: ReasonCodeEntry[];
  referredAt: string | null;
}

export const RECOMMENDATION_DECISIONS = ['approve', 'decline', 'counter_offer'] as const;
export type RecommendationDecision = (typeof RECOMMENDATION_DECISIONS)[number];

export interface RecommendationDto {
  id: string;
  applicationId: string;
  /** The decision record this recommendation answers (ADR-005 R3). */
  decisionRecordId: string;
  decision: RecommendationDecision;
  /** Counter-offer terms; null for approve and decline. */
  amount: string | null;
  tenorMonths: number | null;
  reasonCode: string;
  rationale: string;
  authorId: string;
  authorName: string;
  createdAt: string;
}

export type ApprovalOutcome = 'approved' | 'declined' | 'escalated';

export interface ApprovalDto {
  id: string;
  applicationId: string;
  decisionRecordId: string;
  outcome: ApprovalOutcome;
  approverId: string;
  approverName: string;
  /** The amount decided on and the limit it was judged against. */
  amount: string;
  limit: string;
  reasonCode: string | null;
  rationale: string | null;
  /** The borrower-safe wording of a decline; null for an approval or an escalation. */
  borrowerText: string | null;
  createdAt: string;
}

export interface OverrideReasonDto {
  code: string;
  label: string;
}

/** One row of the referral queue (officer) or the approval queue (approver). */
export interface QueueRowDto {
  applicationId: string;
  applicantName: string;
  amount: string;
  tenorMonths: number;
  status: ApplicationStatus;
  primaryTrigger: string | null;
  referredAt: string | null;
  recommendation: Pick<RecommendationDto, 'decision' | 'amount' | 'tenorMonths' | 'reasonCode' | 'authorName'> | null;
  /** Every recommendation on a referred case is an override of the automated outcome (A31). */
  override: boolean;
  /** The approver's limit minus the recommended amount; null in the officer's queue. */
  headroom: string | null;
}

/** Staff-only summary of the inputs snapshot stored with the decision; never carries a sanctions flag by name. */
export interface DecisionInputsSummaryDto {
  applicantName: string;
  age: number;
  monthlyIncome: string;
  employmentYears: number;
  bureau: {
    file: 'full' | 'thin' | 'none';
    monthlyObligations: string;
    delinquencies12m: number;
    creditHistoryYears: number;
    existingDefault: boolean;
  };
  /** Null when the case is escalated to Compliance and the reader may not see it. */
  kycCleared: boolean | null;
  /** False when the bureau or KYC/AML was unavailable: not consulted, which is not the same as an empty file. */
  bureauConsulted: boolean;
  kycConsulted: boolean;
}

export interface DecisionDto {
  id: string;
  applicationId: string;
  ruleSetVersion: string;
  scorecardVersion: string;
  outcome: DecisionOutcome;
  score: number | null;
  grade: string | null;
  band: DecisionBand | null;
  ruleResults: RuleResult[];
  factorPoints: FactorPoints[];
  /** Staff view; a borrower-safe view only carries borrowerText. */
  reasonCodes: ReasonCodeEntry[];
  /** The applicant data and bureau summary the decision was made on (AC-F2-06). */
  inputs: DecisionInputsSummaryDto;
  simulated: boolean;
  createdAt: string;
  /** Triggers raised after the decision (RF_INCOME_MISMATCH, S5b); omitted when none. The stored record is unchanged. */
  raisedTriggers?: ReasonCodeEntry[];
}

export interface HistoryEntryDto {
  id: string;
  applicationId: string;
  actorType: 'user' | 'system';
  actorName: string;
  action: string;
  fromStatus: ApplicationStatus | null;
  toStatus: ApplicationStatus | null;
  note: Record<string, unknown> | null;
  simulated: boolean;
  createdAt: string;
}

export interface ScheduleRowDto {
  number: number;
  instalment: string;
  interest: string;
  principal: string;
  balance: string;
}

export interface DisbursementDto {
  id: string;
  amount: string;
  status: string;
  simulated: boolean;
}

export interface LoanDto {
  accountNumber: string;
  principal: string;
  tenorMonths: number;
  annualRate: string;
  totalInterest: string;
  totalPaid: string;
  schedule: ScheduleRowDto[];
  disbursement: DisbursementDto;
  simulated: boolean;
}

/** One row of the Booking failed exception queue (loan ops and the supervisor). */
export interface BookingFailedRowDto {
  applicationId: string;
  applicantName: string;
  amount: string;
  tenorMonths: number;
  lastFailedAt: string;
  attempts: number;
  lastFailureReason: string;
  idempotencyKeyRef: string;
}

/** One row of the Compliance queue. */
export interface ComplianceRowDto {
  applicationId: string;
  applicantName: string;
  amount: string;
  tenorMonths: number;
  escalatedAt: string;
}

/** The sanctions detail, for Compliance only (AC-S3-19). */
export interface ComplianceDetailDto {
  applicationId: string;
  applicantName: string;
  escalatedAt: string;
  reasonCode: string;
  staffText: string;
  /** The stored KYC/AML check result and its raw simulated response. */
  screening: { result: unknown; raw: unknown };
  simulated: boolean;
}

/** Optional ISO dates (YYYY-MM-DD) for every report; the range filters on the submission time (LND-RPT-001). */
export interface ReportRange {
  from?: string;
  to?: string;
}

export interface FunnelCounts {
  submitted: number;
  referred: number;
  approved: number;
  declined: number;
  booked: number;
}

/** The origination funnel by product (LND-RPT-001); an application counts for a stage when its history reached it. */
export interface FunnelReportDto {
  from: string | null;
  to: string | null;
  rows: ({ productCode: string; productName: string } & FunnelCounts)[];
  totals: FunnelCounts;
}

export interface TurnaroundFigures {
  /** Applications that reached the end of the stage. */
  count: number;
  /** Whole seconds. */
  medianSeconds: number;
  maxSeconds: number;
}

export const TURNAROUND_STAGES = ['referral', 'decision', 'booking'] as const;
export type TurnaroundStage = (typeof TURNAROUND_STAGES)[number];

/** Turnaround and SLA by stage and by user (LND-RPT-002). `sla` is set for the referral stage only (A35). */
export interface TurnaroundReportDto {
  from: string | null;
  to: string | null;
  /** Figures are business time: weekends and the tenant holidays are not counted (LND-PLT-005). */
  businessDaysOnly: true;
  /** The holiday calendar version the figures used; 0 when the tenant has none. */
  calendarVersion: number;
  stages: (TurnaroundFigures & {
    stage: TurnaroundStage;
    /** Referred to Recommended, Recommended to an outcome, Offer accepted to Booked. */
    label: string;
    byUser: (TurnaroundFigures & { userName: string })[];
    sla?: { targetSeconds: number; withinTarget: number; ended: number; openPastTarget: number };
  })[];
}

/** One generic bucket for escalated sanctions declines, so KO_SANCTIONS never reaches a report (AC-RPT-08). */
export const RESTRICTED_DECLINE_CODE = 'DECLINED_RESTRICTED';

/** The decision mix with reason codes and overrides (LND-RPT-003). */
export interface DecisionMixReportDto {
  from: string | null;
  to: string | null;
  outcomes: { autoApproved: number; declined: number; referred: number };
  overridden: number;
  reasonCodes: { code: string; staffText: string; count: number }[];
}

/** Under this many collection cases the performance rates are indicative only (A-S10c-3). */
export const COLLECTIONS_REPORT_MIN_CASES = 10;

/** Figures of one bucket row or the totals of the collections performance report (LND-RPT-005). Rates have 4 digits, or null when the denominator is 0; money has 2 digits. */
export interface CollectionsPerformanceFigures {
  cases: number;
  cured: number;
  contacts: number;
  /** Contacts with outcome reached, promise_to_pay or refused_to_pay. */
  reached: number;
  promises: number;
  kept: number;
  broken: number;
  open: number;
  overdue: string;
  recovered: string;
  contactRate: string | null;
  promiseKeptRate: string | null;
  cureRate: string | null;
  recoveryRate: string | null;
}

/** Collections performance over the cases created in the range (SIMULATED data, aggregates only). */
export interface CollectionsPerformanceDto {
  simulated: true;
  from: string | null;
  to: string | null;
  lowVolume: boolean;
  rows: ({ bucket: string } & CollectionsPerformanceFigures)[];
  totals: CollectionsPerformanceFigures;
}
