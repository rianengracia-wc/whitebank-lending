import { CONSENT_TYPES } from './status';

/** Consent management (LND-CMP-001). The three F1 types stay in `CONSENT_TYPES` (all required at intake); these two are optional and granted later. */
export const OPTIONAL_CONSENT_TYPES = ['marketing', 'data_sharing'] as const;
export const ALL_CONSENT_TYPES = [...CONSENT_TYPES, ...OPTIONAL_CONSENT_TYPES] as const;
export type AnyConsentType = (typeof ALL_CONSENT_TYPES)[number];

/** Terms is the contract basis, so it cannot be withdrawn through this route (assumption, see docs/assumptions.md). */
export const REVOCABLE_CONSENTS: readonly AnyConsentType[] = ['credit_check', 'data_processing', 'marketing', 'data_sharing'];

/** Only these two are conditions for lending: while one is revoked, the actions below are refused. Marketing and data sharing never block. */
export const BLOCKING_CONSENTS: readonly AnyConsentType[] = ['credit_check', 'data_processing'];

export const CONSENT_BLOCKED_ACTIONS = ['recommend', 'approve_referral', 'accept_offer', 'prepare_booking', 'approve_booking', 'retry_booking'] as const;
export type ConsentBlockedAction = (typeof CONSENT_BLOCKED_ACTIONS)[number];

export const CONSENT_LABELS: Record<AnyConsentType, string> = {
  credit_check: 'Credit check',
  data_processing: 'Data processing',
  terms: 'Terms',
  marketing: 'Marketing',
  data_sharing: 'Data sharing',
};

export const CONSENT_STATUSES = ['active', 'revoked', 'not_given'] as const;
export type ConsentStatus = (typeof CONSENT_STATUSES)[number];

/** The most rows the Compliance consent records list answers (shortcut: no paging in the MVP). */
export const CONSENT_RECORD_LIMIT = 200;

export const TEXT_NOT_ON_FILE = 'text not on file';

export interface ConsentEventDto {
  action: 'granted' | 'revoked';
  termsVersion: string;
  channel: string;
  actorName: string | null;
  at: string;
  reason: string | null;
}

export interface ConsentViewDto {
  type: AnyConsentType;
  status: ConsentStatus;
  revocable: boolean;
  /** What a loan officer may do with it now; the API still checks the role. */
  availableAction: 'revoke' | 'grant' | null;
  termsVersion: string | null;
  /** The text of the version the consent was recorded under, or "text not on file". Null while not given. */
  text: string | null;
  simulated: boolean;
  channel: string | null;
  /** When the consent was last granted or revoked. */
  changedAt: string | null;
  /** The F1 grant first, then every later event, oldest first. */
  trail: ConsentEventDto[];
}

export interface ConsentsDto {
  consents: ConsentViewDto[];
  /** Actions the revoked consents block; empty when nothing blocks. */
  blocks: ConsentBlockedAction[];
  blockedBy: AnyConsentType[];
}

export interface ConsentRecordDto {
  applicationId: string;
  applicantName: string;
  type: AnyConsentType;
  status: Exclude<ConsentStatus, 'not_given'>;
  termsVersion: string;
  channel: string;
  changedAt: string;
  changedBy: string | null;
  reason: string | null;
}

export interface ConsentRecordsDto {
  records: ConsentRecordDto[];
  total: number;
}
