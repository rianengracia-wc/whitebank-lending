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
  simulated: boolean;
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
