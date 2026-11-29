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
  simulated: boolean;
}

export interface OfferDto {
  amount: string;
  tenorMonths: number;
  annualRate: string;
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
  kycCleared: boolean;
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
