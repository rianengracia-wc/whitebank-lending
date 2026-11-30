import { Column, CreateDateColumn, Entity, PrimaryColumn, PrimaryGeneratedColumn } from 'typeorm';

/**
 * Plain column entities; no relations, so each module reads and writes by id. Every table carries `tenant_id`
 * (assumption A14). NUMERIC columns come back from the driver as strings and are never turned into floats
 * (ADR-001 R1). `case_history` and `decision_records` are append-only: the database refuses UPDATE and DELETE.
 */

@Entity('users')
export class UserEntity {
  @PrimaryGeneratedColumn('uuid') id!: string;
  @Column({ name: 'tenant_id' }) tenantId!: string;
  @Column() username!: string;
  @Column({ name: 'full_name' }) fullName!: string;
  @Column() role!: string;
  @Column({ name: 'password_hash' }) passwordHash!: string;
  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' }) createdAt!: Date;
}

@Entity('products')
export class ProductEntity {
  @PrimaryGeneratedColumn('uuid') id!: string;
  @Column({ name: 'tenant_id' }) tenantId!: string;
  @Column() code!: string;
  @Column() name!: string;
  @Column({ name: 'min_amount', type: 'numeric', precision: 18, scale: 2 }) minAmount!: string;
  @Column({ name: 'max_amount', type: 'numeric', precision: 18, scale: 2 }) maxAmount!: string;
  @Column({ name: 'min_tenor_months', type: 'int' }) minTenorMonths!: number;
  @Column({ name: 'max_tenor_months', type: 'int' }) maxTenorMonths!: number;
  @Column({ name: 'annual_rate', type: 'numeric', precision: 7, scale: 4 }) annualRate!: string;
  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' }) createdAt!: Date;
}

@Entity('ruleset_versions')
export class RuleSetVersionEntity {
  @PrimaryGeneratedColumn('uuid') id!: string;
  @Column({ name: 'tenant_id' }) tenantId!: string;
  @Column({ name: 'product_id', type: 'uuid' }) productId!: string;
  @Column() version!: string;
  @Column({ type: 'jsonb' }) config!: unknown;
  /** draft, in_review, published or archived; only the published row is pinned to new applications (S9a). */
  @Column({ default: 'draft' }) status!: string;
  @Column({ name: 'drafted_by', type: 'uuid', nullable: true }) draftedBy!: string | null;
  @Column({ name: 'approved_by', type: 'uuid', nullable: true }) approvedBy!: string | null;
  @Column({ name: 'published_at', type: 'timestamptz', nullable: true }) publishedAt!: Date | null;
  /** Requested date while a Draft or In review (null: when approved), the actual date once Published (S9a effective dates). */
  @Column({ name: 'effective_from', type: 'timestamptz', nullable: true }) effectiveFrom!: Date | null;
  @Column({ name: 'rejection_reason', type: 'text', nullable: true }) rejectionReason!: string | null;
  @Column({ name: 'based_on_version', type: 'text', nullable: true }) basedOnVersion!: string | null;
  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' }) createdAt!: Date;
}

/** One row per rule-set step; the table refuses update and delete (S9a, ADR-005 R2). */
@Entity('ruleset_change_log')
export class RuleSetChangeLogEntity {
  @PrimaryGeneratedColumn('uuid') id!: string;
  @Column({ name: 'tenant_id' }) tenantId!: string;
  @Column({ name: 'ruleset_version_id', type: 'uuid' }) rulesetVersionId!: string;
  @Column() action!: string;
  @Column({ name: 'actor_id', type: 'uuid' }) actorId!: string;
  @Column({ type: 'text', nullable: true }) note!: string | null;
  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' }) createdAt!: Date;
}

/** The simulated core's customer record (read through the core port). */
@Entity('sim_customers')
export class SimCustomerEntity {
  @PrimaryGeneratedColumn('uuid') id!: string;
  @Column({ name: 'tenant_id' }) tenantId!: string;
  @Column() name!: string;
  @Column({ name: 'date_of_birth', type: 'date' }) dateOfBirth!: string;
  @Column({ name: 'monthly_income', type: 'numeric', precision: 18, scale: 2 }) monthlyIncome!: string;
  @Column({ name: 'employment_years', type: 'int' }) employmentYears!: number;
}

@Entity('applicants')
export class ApplicantEntity {
  @PrimaryGeneratedColumn('uuid') id!: string;
  @Column({ name: 'tenant_id' }) tenantId!: string;
  @Column() name!: string;
  @Column({ name: 'customer_id', type: 'uuid' }) customerId!: string;
  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' }) createdAt!: Date;
}

@Entity('applications')
export class ApplicationEntity {
  @PrimaryGeneratedColumn('uuid') id!: string;
  @Column({ name: 'tenant_id' }) tenantId!: string;
  @Column({ name: 'applicant_id', type: 'uuid' }) applicantId!: string;
  @Column({ name: 'product_id', type: 'uuid' }) productId!: string;
  @Column({ name: 'ruleset_version_id', type: 'uuid' }) ruleSetVersionId!: string;
  @Column({ type: 'numeric', precision: 18, scale: 2 }) amount!: string;
  @Column({ name: 'tenor_months', type: 'int' }) tenorMonths!: number;
  @Column() status!: string;
  @Column({ name: 'created_by', type: 'uuid' }) createdBy!: string;
  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' }) createdAt!: Date;
  @Column({ name: 'updated_at', type: 'timestamptz', default: () => 'now()' }) updatedAt!: Date;
  @Column({ name: 'offer_accepted_at', type: 'timestamptz', nullable: true }) offerAcceptedAt!: Date | null;
  @Column({ name: 'offer_accepted_by', type: 'uuid', nullable: true }) offerAcceptedBy!: string | null;
  /** The terms offered to the borrower; null until auto-approval or approval. The request in mount and 	enorMonths never changes. */
  @Column({ name: 'offered_amount', type: 'numeric', precision: 18, scale: 2, nullable: true }) offeredAmount!: string | null;
  @Column({ name: 'offered_tenor_months', type: 'int', nullable: true }) offeredTenorMonths!: number | null;
  /** When the offer stops being open for acceptance; null for an offer made before S2b or no offer yet (A55). */
  @Column({ name: 'offer_expires_at', type: 'timestamptz', nullable: true }) offerExpiresAt!: Date | null;
  /** Set when the case is Withdrawn, Cancelled or Expired; closedBy is null when the system expired the offer. */
  @Column({ name: 'closed_reason', type: 'text', nullable: true }) closedReason!: string | null;
  @Column({ name: 'closed_by', type: 'uuid', nullable: true }) closedBy!: string | null;
  @Column({ name: 'closed_at', type: 'timestamptz', nullable: true }) closedAt!: Date | null;
}

@Entity('application_consents')
export class ApplicationConsentEntity {
  @PrimaryGeneratedColumn('uuid') id!: string;
  @Column({ name: 'tenant_id' }) tenantId!: string;
  @Column({ name: 'application_id', type: 'uuid' }) applicationId!: string;
  @Column() type!: string;
  @Column({ name: 'granted_at', type: 'timestamptz' }) grantedAt!: Date;
  @Column({ name: 'terms_version' }) termsVersion!: string;
  @Column() channel!: string;
}

@Entity('check_results')
export class CheckResultEntity {
  @PrimaryGeneratedColumn('uuid') id!: string;
  @Column({ name: 'tenant_id' }) tenantId!: string;
  @Column({ name: 'application_id', type: 'uuid' }) applicationId!: string;
  @Column() kind!: string;
  @Column({ type: 'jsonb' }) result!: unknown;
  @Column({ type: 'jsonb' }) raw!: unknown;
  @Column({ type: 'boolean', default: true }) simulated!: boolean;
  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' }) createdAt!: Date;
}

/** Append-only (ADR-005): the database refuses UPDATE and DELETE. Score and grade are null after a knockout. */
@Entity('decision_records')
export class DecisionRecordEntity {
  @PrimaryGeneratedColumn('uuid') id!: string;
  @Column({ name: 'tenant_id' }) tenantId!: string;
  @Column({ name: 'application_id', type: 'uuid' }) applicationId!: string;
  @Column({ name: 'ruleset_version' }) ruleSetVersion!: string;
  @Column({ name: 'scorecard_version' }) scorecardVersion!: string;
  @Column({ type: 'jsonb' }) inputs!: unknown;
  @Column({ name: 'rule_results', type: 'jsonb' }) ruleResults!: unknown;
  @Column({ type: 'int', nullable: true }) score!: number | null;
  @Column({ type: 'text', nullable: true }) grade!: string | null;
  @Column({ type: 'text', nullable: true }) band!: string | null;
  @Column({ name: 'factor_points', type: 'jsonb', nullable: true }) factorPoints!: unknown;
  @Column({ name: 'reason_codes', type: 'jsonb' }) reasonCodes!: unknown;
  @Column() outcome!: string;
  @Column({ type: 'boolean', default: true }) simulated!: boolean;
  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' }) createdAt!: Date;
}

/** Append-only (ADR-005, AC-F1-28): the database refuses UPDATE and DELETE. */
@Entity('case_history')
export class CaseHistoryEntity {
  @PrimaryGeneratedColumn('increment', { type: 'bigint' }) id!: string;
  @Column({ name: 'tenant_id' }) tenantId!: string;
  @Column({ name: 'application_id', type: 'uuid' }) applicationId!: string;
  @Column({ name: 'actor_type' }) actorType!: string;
  @Column({ name: 'actor_id', type: 'uuid', nullable: true }) actorId!: string | null;
  @Column({ name: 'actor_name' }) actorName!: string;
  @Column() action!: string;
  @Column({ name: 'from_status', type: 'text', nullable: true }) fromStatus!: string | null;
  @Column({ name: 'to_status', type: 'text', nullable: true }) toStatus!: string | null;
  @Column({ type: 'jsonb', nullable: true }) note!: Record<string, unknown> | null;
  @Column({ type: 'boolean', default: false }) simulated!: boolean;
  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' }) createdAt!: Date;
}

@Entity('booking_requests')
export class BookingRequestEntity {
  @PrimaryGeneratedColumn('uuid') id!: string;
  @Column({ name: 'tenant_id' }) tenantId!: string;
  @Column({ name: 'application_id', type: 'uuid' }) applicationId!: string;
  @Column() status!: string;
  @Column({ name: 'prepared_by', type: 'uuid' }) preparedBy!: string;
  @Column({ name: 'prepared_at', type: 'timestamptz', default: () => 'now()' }) preparedAt!: Date;
  @Column({ name: 'approved_by', type: 'uuid', nullable: true }) approvedBy!: string | null;
  @Column({ name: 'approved_at', type: 'timestamptz', nullable: true }) approvedAt!: Date | null;
  @Column({ name: 'idempotency_key', type: 'text', nullable: true }) idempotencyKey!: string | null;
  @Column({ name: 'loan_account_number', type: 'text', nullable: true }) loanAccountNumber!: string | null;
  /** Core attempts so far, across the automatic ones and every manual retry (A43). */
  @Column({ type: 'int', default: 0 }) attempts!: number;
  @Column({ name: 'last_failure_reason', type: 'text', nullable: true }) lastFailureReason!: string | null;
  @Column({ name: 'last_attempt_at', type: 'timestamptz', nullable: true }) lastAttemptAt!: Date | null;
}

/** A case declined by the sanctions knockout and escalated to Compliance. Append-only; its existence makes the case read-only (D9). */
@Entity('compliance_escalations')
export class ComplianceEscalationEntity {
  @PrimaryGeneratedColumn('uuid') id!: string;
  @Column({ name: 'tenant_id' }) tenantId!: string;
  @Column({ name: 'application_id', type: 'uuid' }) applicationId!: string;
  @Column({ name: 'decision_record_id', type: 'uuid' }) decisionRecordId!: string;
  @Column({ name: 'reason_code' }) reasonCode!: string;
  @Column({ type: 'jsonb' }) detail!: unknown;
  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' }) createdAt!: Date;
}

@Entity('sim_loan_accounts')
export class SimLoanAccountEntity {
  @PrimaryGeneratedColumn('uuid') id!: string;
  @Column({ name: 'tenant_id' }) tenantId!: string;
  @Column({ name: 'idempotency_key' }) idempotencyKey!: string;
  @Column({ name: 'application_id', type: 'uuid' }) applicationId!: string;
  @Column({ name: 'account_number' }) accountNumber!: string;
  @Column({ type: 'numeric', precision: 18, scale: 2 }) principal!: string;
  @Column({ name: 'tenor_months', type: 'int' }) tenorMonths!: number;
  @Column({ name: 'annual_rate', type: 'numeric', precision: 7, scale: 4 }) annualRate!: string;
  @Column({ name: 'total_interest', type: 'numeric', precision: 18, scale: 2 }) totalInterest!: string;
  @Column({ name: 'total_paid', type: 'numeric', precision: 18, scale: 2 }) totalPaid!: string;
  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' }) createdAt!: Date;
}

@Entity('sim_schedule_rows')
export class SimScheduleRowEntity {
  @PrimaryColumn({ name: 'account_id', type: 'uuid' }) accountId!: string;
  @PrimaryColumn({ type: 'int' }) number!: number;
  @Column({ type: 'numeric', precision: 18, scale: 2 }) instalment!: string;
  @Column({ type: 'numeric', precision: 18, scale: 2 }) interest!: string;
  @Column({ type: 'numeric', precision: 18, scale: 2 }) principal!: string;
  @Column({ type: 'numeric', precision: 18, scale: 2 }) balance!: string;
}

@Entity('sim_disbursements')
export class SimDisbursementEntity {
  @PrimaryGeneratedColumn('uuid') id!: string;
  @Column({ name: 'tenant_id' }) tenantId!: string;
  @Column({ name: 'idempotency_key' }) idempotencyKey!: string;
  @Column({ name: 'application_id', type: 'uuid' }) applicationId!: string;
  @Column({ name: 'account_number' }) accountNumber!: string;
  @Column({ type: 'numeric', precision: 18, scale: 2 }) amount!: string;
  @Column() status!: string;
  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' }) createdAt!: Date;
}


@Entity('override_reason_codes')
export class OverrideReasonCodeEntity {
  @PrimaryColumn() code!: string;
  @Column({ name: 'tenant_id' }) tenantId!: string;
  @Column() label!: string;
}

/** A loan officer's recommendation on a referred case. Immutable (ADR-005 R2, R3); one per application. */
@Entity('recommendations')
export class RecommendationEntity {
  @PrimaryGeneratedColumn('uuid') id!: string;
  @Column({ name: 'tenant_id' }) tenantId!: string;
  @Column({ name: 'application_id', type: 'uuid' }) applicationId!: string;
  @Column({ name: 'decision_record_id', type: 'uuid' }) decisionRecordId!: string;
  @Column() decision!: string;
  @Column({ type: 'numeric', precision: 18, scale: 2, nullable: true }) amount!: string | null;
  @Column({ name: 'tenor_months', type: 'int', nullable: true }) tenorMonths!: number | null;
  @Column({ name: 'reason_code' }) reasonCode!: string;
  @Column() rationale!: string;
  @Column({ name: 'author_id', type: 'uuid' }) authorId!: string;
  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' }) createdAt!: Date;
}

/** An approver's approval, decline or escalation. Immutable (ADR-005 R2, R3); one per application. */
@Entity('approvals')
export class ApprovalEntity {
  @PrimaryGeneratedColumn('uuid') id!: string;
  @Column({ name: 'tenant_id' }) tenantId!: string;
  @Column({ name: 'application_id', type: 'uuid' }) applicationId!: string;
  @Column({ name: 'decision_record_id', type: 'uuid' }) decisionRecordId!: string;
  @Column() outcome!: string;
  @Column({ name: 'approver_id', type: 'uuid' }) approverId!: string;
  @Column({ type: 'numeric', precision: 18, scale: 2 }) amount!: string;
  @Column({ name: 'limit_amount', type: 'numeric', precision: 18, scale: 2 }) limitAmount!: string;
  @Column({ name: 'reason_code', type: 'varchar', nullable: true }) reasonCode!: string | null;
  @Column({ type: 'varchar', nullable: true }) rationale!: string | null;
  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' }) createdAt!: Date;
}

/** Versioned tenant branding and localisation (LND-PLT-003). The highest active version is served. */
@Entity('tenant_settings')
export class TenantSettingsEntity {
  @PrimaryGeneratedColumn('uuid') id!: string;
  @Column({ name: 'tenant_id' }) tenantId!: string;
  @Column({ type: 'int' }) version!: number;
  @Column({ default: true }) active!: boolean;
  @Column({ name: 'product_name' }) productName!: string;
  @Column({ name: 'logo_url', type: 'varchar', nullable: true }) logoUrl!: string | null;
  @Column({ type: 'jsonb' }) theme!: Record<string, string>;
  @Column() locale!: string;
  @Column() currency!: string;
  @Column({ name: 'date_style' }) dateStyle!: string;
  @Column({ name: 'time_zone' }) timeZone!: string;
  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' }) createdAt!: Date;
}

/** A tenant holiday calendar version (LND-PLT-005). The highest active version is in force. */
@Entity('holiday_calendars')
export class HolidayCalendarEntity {
  @PrimaryColumn({ name: 'tenant_id' }) tenantId!: string;
  @PrimaryColumn({ type: 'int' }) version!: number;
  @Column({ default: true }) active!: boolean;
  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' }) createdAt!: Date;
}

/** One holiday of a calendar version, SIMULATED seed data. Append-only: the database refuses UPDATE and DELETE. */
@Entity('holidays')
export class HolidayEntity {
  @PrimaryColumn({ name: 'tenant_id' }) tenantId!: string;
  @PrimaryColumn({ name: 'calendar_version', type: 'int' }) calendarVersion!: number;
  /** Read as text, YYYY-MM-DD, so the driver never turns it into a local Date. */
  @PrimaryColumn({ name: 'holiday_date', type: 'date' }) holidayDate!: string;
  @Column() name!: string;
  @Column() kind!: string;
  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' }) createdAt!: Date;
}

/** The text of a consent for one terms version (simulated sample text). Append-only. */
@Entity('consent_texts')
export class ConsentTextEntity {
  @PrimaryGeneratedColumn('uuid') id!: string;
  @Column({ name: 'tenant_id' }) tenantId!: string;
  @Column() type!: string;
  @Column() version!: string;
  @Column() text!: string;
  @Column({ type: 'boolean', default: true }) simulated!: boolean;
  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' }) createdAt!: Date;
}

/** A grant or a revocation of one consent of one application. Append-only; the latest event is the status (S10b). */
@Entity('consent_events')
export class ConsentEventEntity {
  @PrimaryGeneratedColumn('uuid') id!: string;
  @Column({ name: 'tenant_id' }) tenantId!: string;
  @Column({ name: 'application_id', type: 'uuid' }) applicationId!: string;
  @Column() type!: string;
  @Column() action!: 'granted' | 'revoked';
  @Column({ name: 'terms_version' }) termsVersion!: string;
  @Column() channel!: string;
  @Column({ name: 'actor_id', type: 'uuid' }) actorId!: string;
  @Column({ type: 'varchar', nullable: true }) reason!: string | null;
  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' }) createdAt!: Date;
}

/** S5a: the checklist of a product, as seeded configuration. A case uses the latest version created at or before it. */
@Entity('document_checklists')
export class DocumentChecklistEntity {
  @PrimaryGeneratedColumn('uuid') id!: string;
  @Column({ name: 'tenant_id' }) tenantId!: string;
  @Column({ name: 'product_id', type: 'uuid' }) productId!: string;
  @Column() version!: string;
  @Column({ type: 'jsonb' }) items!: unknown;
  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' }) createdAt!: Date;
}

@Entity('document_retention_rules')
export class DocumentRetentionRuleEntity {
  @PrimaryColumn({ name: 'document_type' }) documentType!: string;
  @Column({ name: 'tenant_id' }) tenantId!: string;
  @Column({ type: 'int' }) years!: number;
}

/** Append-only: the checklist rows resolved for one case, so reading it again never changes it. */
@Entity('case_document_requirements')
export class CaseDocumentRequirementEntity {
  @PrimaryGeneratedColumn('uuid') id!: string;
  @Column({ name: 'tenant_id' }) tenantId!: string;
  @Column({ name: 'application_id', type: 'uuid' }) applicationId!: string;
  @Column({ name: 'checklist_version' }) checklistVersion!: string;
  @Column({ name: 'document_type' }) documentType!: string;
  @Column() label!: string;
  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' }) createdAt!: Date;
}

/** Append-only (the document bytes). Written through the storage port, never overwritten. */
@Entity('document_blobs')
export class DocumentBlobEntity {
  @PrimaryColumn({ name: 'storage_key' }) storageKey!: string;
  @Column({ name: 'tenant_id' }) tenantId!: string;
  @Column({ type: 'bytea' }) content!: Buffer;
  @Column({ name: 'size_bytes', type: 'int' }) sizeBytes!: number;
  @Column() sha256!: string;
  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' }) createdAt!: Date;
}

/** Append-only: version n+1 is a new row; an earlier version is never changed. */
@Entity('document_versions')
export class DocumentVersionEntity {
  @PrimaryGeneratedColumn('uuid') id!: string;
  @Column({ name: 'tenant_id' }) tenantId!: string;
  @Column({ name: 'application_id', type: 'uuid' }) applicationId!: string;
  @Column({ name: 'document_type' }) documentType!: string;
  @Column({ type: 'int' }) version!: number;
  @Column({ name: 'file_name' }) fileName!: string;
  @Column({ name: 'media_type' }) mediaType!: string;
  @Column({ name: 'size_bytes', type: 'int' }) sizeBytes!: number;
  @Column() sha256!: string;
  @Column({ name: 'storage_key' }) storageKey!: string;
  @Column({ name: 'scan_verdict' }) scanVerdict!: string;
  @Column({ name: 'scan_simulated', type: 'boolean' }) scanSimulated!: boolean;
  @Column({ name: 'uploaded_by', type: 'uuid' }) uploadedBy!: string;
  @Column({ name: 'uploaded_by_name' }) uploadedByName!: string;
  @Column({ name: 'retain_until', type: 'timestamptz' }) retainUntil!: Date;
  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' }) createdAt!: Date;
}

/** Append-only: the latest review of a version wins; an earlier review stays readable. */
@Entity('document_reviews')
export class DocumentReviewEntity {
  @PrimaryGeneratedColumn('uuid') id!: string;
  @Column({ name: 'tenant_id' }) tenantId!: string;
  @Column({ name: 'application_id', type: 'uuid' }) applicationId!: string;
  @Column({ name: 'version_id', type: 'uuid' }) versionId!: string;
  @Column() decision!: string;
  @Column({ type: 'text', nullable: true }) reason!: string | null;
  @Column({ name: 'reviewer_id', type: 'uuid' }) reviewerId!: string;
  @Column({ name: 'reviewer_name' }) reviewerName!: string;
  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' }) createdAt!: Date;
}

/** Append-only: the SIMULATED OCR's reading of one proof of income version (S5b). The raised trigger is derived from these rows. */
@Entity('income_checks')
export class IncomeCheckEntity {
  @PrimaryGeneratedColumn('uuid') id!: string;
  @Column({ name: 'tenant_id' }) tenantId!: string;
  @Column({ name: 'application_id', type: 'uuid' }) applicationId!: string;
  @Column({ name: 'version_id', type: 'uuid' }) versionId!: string;
  @Column() outcome!: string;
  @Column({ name: 'stated_monthly_income', type: 'numeric', precision: 18, scale: 2, nullable: true }) statedMonthlyIncome!: string | null;
  @Column({ name: 'declared_monthly_income', type: 'numeric', precision: 18, scale: 2 }) declaredMonthlyIncome!: string;
  @Column({ type: 'numeric', precision: 18, scale: 2, nullable: true }) difference!: string | null;
  @Column({ name: 'tolerance_percent', type: 'smallint' }) tolerancePercent!: number;
  @Column({ type: 'boolean' }) simulated!: boolean;
  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' }) createdAt!: Date;
}

export const ALL_ENTITIES = [
  UserEntity,
  ProductEntity,
  RuleSetVersionEntity,
  RuleSetChangeLogEntity,
  SimCustomerEntity,
  ApplicantEntity,
  ApplicationEntity,
  ApplicationConsentEntity,
  CheckResultEntity,
  DecisionRecordEntity,
  CaseHistoryEntity,
  BookingRequestEntity,
  SimLoanAccountEntity,
  SimScheduleRowEntity,
  SimDisbursementEntity,
  OverrideReasonCodeEntity,
  RecommendationEntity,
  ApprovalEntity,
  TenantSettingsEntity,
  ComplianceEscalationEntity,
  ConsentTextEntity,
  ConsentEventEntity,
  DocumentChecklistEntity,
  DocumentRetentionRuleEntity,
  CaseDocumentRequirementEntity,
  DocumentBlobEntity,
  DocumentVersionEntity,
  DocumentReviewEntity,
  IncomeCheckEntity,
  HolidayCalendarEntity,
  HolidayEntity,
];
