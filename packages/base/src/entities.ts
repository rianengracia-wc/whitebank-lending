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

export const ALL_ENTITIES = [
  UserEntity,
  ProductEntity,
  RuleSetVersionEntity,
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
];
