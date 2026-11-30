import { randomUUID } from 'node:crypto';
import { DataSource } from 'typeorm';
import { DEFAULT_TENANT_SETTINGS, type ApplicationStatus } from '@whitebank/core';
import { MARIA, RULESET_V1, RULESET_V2, SEED_IDS, TENANT_ID } from '../seed-data';
import { seed } from '../seed';

/** Helpers for tests. Not used by production code. */

export const UNREACHABLE_URL = 'postgres://wb:topsecretpw@127.0.0.1:1/whitebank';

/**
 * Tests that need a real database: run when DATABASE_URL is set; skipped with a warning locally; fail when CI is
 * 'true' and DATABASE_URL is missing (a skipped test must never read as a pass in CI).
 */
export function itWithDb(name: string, fn: jest.ProvidesCallback, timeout?: number): void {
  if (process.env.DATABASE_URL) return void it(name, fn, timeout);
  if (process.env.CI === 'true') {
    return void it(name, () => {
      throw new Error('DATABASE_URL is required when CI is true');
    });
  }
  console.warn(`WARNING: DATABASE_URL not set, SKIPPING database test: ${name}`);
  it.skip(name, fn);
}

// seeders is emptied with the tables it describes, or the reseed below would be skipped.
const TABLES = [
  'collection_case_history',
  'collection_promises',
  'collection_contacts',
  'collection_cases',
  'collections_config',
  'sim_delinquent_loans',
  'sim_missed_installments',
  'consent_events',
  'consent_texts',
  'holidays',
  'holiday_calendars',
  'seeders',
  'compliance_escalations',
  'approvals',
  'recommendations',
  'sim_disbursements',
  'sim_schedule_rows',
  'sim_loan_accounts',
  'booking_requests',
  'case_history',
  'decision_records',
  'check_results',
  'application_consents',
  'applications',
  'applicants',
  'sim_customers',
  'ruleset_change_log',
  'ruleset_versions',
  'override_reason_codes',
  'tenant_settings',
  'products',
  'users',
];

/** Migrates, empties every table and reseeds, so each suite starts from the same state. */
export async function resetAndSeed(dataSource: DataSource): Promise<void> {
  const url = (dataSource.options as { url?: string }).url ?? '';
  const name = decodeURIComponent(new URL(url.replace(/^postgres(ql)?:/, 'http:')).pathname.slice(1));
  if (!/test/i.test(name)) throw new Error('Refusing to truncate a database whose name does not contain "test".');
  await dataSource.runMigrations();
  await dataSource.query(`TRUNCATE ${TABLES.join(', ')} RESTART IDENTITY CASCADE`);
  await seed(dataSource);
}

export interface TestApplicationOptions {
  status?: Exclude<ApplicationStatus, 'Booked'>;
  amount?: string;
  tenorMonths?: number;
  applicantId?: string;
  createdBy?: string;
  /** Who prepared the booking when status is 'Pending booking approval'. */
  preparedBy?: string;
  /** The rule set the application is pinned to (default v1). */
  ruleSetId?: string;
  /** The recommendation, for Recommended, Approved and Escalated (default: a counter-offer of 120,000.00 over 36 months). */
  recommendation?: { decision?: 'approve' | 'decline' | 'counter_offer'; amount?: string; tenorMonths?: number; reasonCode?: string; authorId?: string };
  /** For Declined: a sanctions decline escalated to Compliance (KO_SANCTIONS record and the escalation row). */
  escalated?: boolean;
  /** For Booking failed: the idempotency key of the failed booking (default "k-fixture") and its attempt count (default 3). */
  failedBooking?: { key?: string; attempts?: number };
  /** The approver and the limit recorded on the approval of an Approved or Escalated case (default Rina, 1,000,000.00). */
  approval?: { approverId?: string; limit?: string };
}

const REFERRAL_STATUSES: ApplicationStatus[] = ['Referred', 'Recommended', 'Approved', 'Escalated'];

/**
 * Inserts an application directly in the requested status, with its consents, a decision record, a history trail,
 * and (for later statuses) the recommendation, the approval, the offer acceptance and the pending booking, bypassing
 * the API. Referral statuses carry a thin-file referral (score 612, RF_THIN_FILE). 'Booked' is reached only through
 * the booking service.
 */
export async function createApplicationInStatus(dataSource: DataSource, options: TestApplicationOptions = {}): Promise<string> {
  const status = options.status ?? 'Auto-approved';
  const amount = options.amount ?? '150000.00';
  const tenor = options.tenorMonths ?? 24;
  const createdBy = options.createdBy ?? SEED_IDS.paolo;
  const id = randomUUID();
  const referral = REFERRAL_STATUSES.includes(status);
  const accepted = ['Offer accepted', 'Pending booking approval', 'Booking failed'].includes(status);
  const sanctions = status === 'Declined' && options.escalated === true;
  const outcome = status === 'Declined' ? 'decline' : referral ? 'refer' : 'auto_approve';
  const rec = {
    decision: options.recommendation?.decision ?? 'counter_offer',
    amount: options.recommendation?.amount ?? '120000.00',
    tenorMonths: options.recommendation?.tenorMonths ?? 36,
    reasonCode: options.recommendation?.reasonCode ?? 'OV_MITIGATING_FACTORS',
    authorId: options.recommendation?.authorId ?? SEED_IDS.paolo,
  };
  const hasRecommendation = ['Recommended', 'Approved', 'Escalated'].includes(status);
  const hasApproval = ['Approved', 'Escalated'].includes(status);
  // A recommended case needs the authority limit, which only rule set v2 carries (ADR-003 R3); the others default to v1.
  const ruleSetId = options.ruleSetId ?? (hasRecommendation ? SEED_IDS.ruleSetV2 : SEED_IDS.ruleSetV1);
  // The offer: what was requested once approved automatically, what was recommended once approved by an approver.
  const offer: { amount: string; tenor: number } | null =
    ['Auto-approved', 'Offer accepted', 'Pending booking approval', 'Booking failed'].includes(status)
      ? { amount, tenor }
      : status === 'Approved'
        ? rec.decision === 'counter_offer'
          ? { amount: rec.amount, tenor: rec.tenorMonths }
          : { amount, tenor }
        : null;

  await dataSource.transaction(async (m) => {
    await m.query(
      `INSERT INTO applications (id, tenant_id, applicant_id, product_id, ruleset_version_id, amount, tenor_months, status, created_by, offer_accepted_at, offer_accepted_by, offered_amount, offered_tenor_months)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)`,
      [id, TENANT_ID, options.applicantId ?? SEED_IDS.mariaApplicant, SEED_IDS.product, ruleSetId, amount, tenor, status, createdBy, accepted ? new Date() : null, accepted ? createdBy : null, offer?.amount ?? null, offer?.tenor ?? null],
    );
    for (const type of ['credit_check', 'data_processing', 'terms']) {
      await m.query(
        `INSERT INTO application_consents (tenant_id, application_id, type, granted_at, terms_version, channel) VALUES ($1,$2,$3,now(),$4,'staff')`,
        [TENANT_ID, id, type, RULESET_V1.termsVersion],
      );
    }
    let decisionRecordId: string | null = null;
    if (status !== 'Submitted') {
      const thinFile = [{ code: 'RF_THIN_FILE', staffText: RULESET_V2.reasonCodes.RF_THIN_FILE.staffText, borrowerText: RULESET_V2.reasonCodes.RF_THIN_FILE.borrowerText }];
      const [row] = await m.query(
        `INSERT INTO decision_records (tenant_id, application_id, ruleset_version, scorecard_version, inputs, rule_results, score, grade, band, factor_points, reason_codes, outcome)
         VALUES ($1,$2,$3,'v1',$4,$10,$5,$6,$7,'[]',$8,$9) RETURNING id`,
        [
          TENANT_ID,
          id,
          ruleSetId === SEED_IDS.ruleSetV2 ? 'v2' : 'v1',
          JSON.stringify({ customer: MARIA, application: { amount, tenorMonths: tenor } }),
          sanctions ? null : referral ? 612 : 742,
          sanctions ? null : referral ? 'C' : 'A',
          sanctions ? null : referral ? 'refer' : 'approve',
          JSON.stringify(sanctions ? [{ code: 'KO_SANCTIONS', ...RULESET_V1.reasonCodes.KO_SANCTIONS }] : referral ? thinFile : []),
          outcome,
          JSON.stringify(sanctions ? [{ rule: 'sanctions', passed: false }] : []),
        ],
      );
      decisionRecordId = row.id;
    }
    const decided: ApplicationStatus = status === 'Declined' || referral ? (status === 'Declined' ? 'Declined' : 'Referred') : 'Auto-approved';
    const trail: [ApplicationStatus | null, ApplicationStatus][] = [[null, 'Submitted']];
    if (status !== 'Submitted') trail.push(['Submitted', decided]);
    if (hasRecommendation) trail.push(['Referred', 'Recommended']);
    if (hasApproval) trail.push(['Recommended', status as ApplicationStatus]);
    if (accepted) trail.push(['Auto-approved', 'Offer accepted']);
    if (status === 'Pending booking approval' || status === 'Booking failed') trail.push(['Offer accepted', 'Pending booking approval']);
    if (status === 'Booking failed') trail.push(['Pending booking approval', 'Booking failed']);
    for (const [from, to] of trail) {
      await m.query(
        `INSERT INTO case_history (tenant_id, application_id, actor_type, actor_id, actor_name, action, from_status, to_status)
         VALUES ($1,$2,'user',$3,'Test fixture','fixture',$4,$5)`,
        [TENANT_ID, id, createdBy, from, to],
      );
    }
    if (hasRecommendation && decisionRecordId) {
      await m.query(
        `INSERT INTO recommendations (tenant_id, application_id, decision_record_id, decision, amount, tenor_months, reason_code, rationale, author_id)
         VALUES ($1,$2,$3,$4,$5,$6,$7,'Fixture rationale for the test',$8)`,
        [TENANT_ID, id, decisionRecordId, rec.decision, rec.decision === 'counter_offer' ? rec.amount : null, rec.decision === 'counter_offer' ? rec.tenorMonths : null, rec.reasonCode, rec.authorId],
      );
    }
    if (hasApproval && decisionRecordId) {
      await m.query(
        `INSERT INTO approvals (tenant_id, application_id, decision_record_id, outcome, approver_id, amount, limit_amount)
         VALUES ($1,$2,$3,$4,$5,$6,$7)`,
        [TENANT_ID, id, decisionRecordId, status === 'Approved' ? 'approved' : 'escalated', options.approval?.approverId ?? SEED_IDS.rina, rec.decision === 'counter_offer' ? rec.amount : amount, options.approval?.limit ?? '1000000.00'],
      );
    }
    if (status === 'Pending booking approval') {
      await m.query(
        `INSERT INTO booking_requests (tenant_id, application_id, status, prepared_by) VALUES ($1,$2,'pending',$3)`,
        [TENANT_ID, id, options.preparedBy ?? SEED_IDS.marco],
      );
    }
    if (status === 'Booking failed') {
      // Prepared by Marco, approved by Ella, then the core did not answer: the key and the approval stay for the retry.
      await m.query(
        `INSERT INTO booking_requests (tenant_id, application_id, status, prepared_by, approved_by, approved_at, idempotency_key, attempts, last_failure_reason, last_attempt_at)
         VALUES ($1,$2,'failed',$3,$4,now(),$5,$6,'The core did not answer in time',now())`,
        [TENANT_ID, id, options.preparedBy ?? SEED_IDS.marco, SEED_IDS.ella, options.failedBooking?.key ?? 'k-fixture', options.failedBooking?.attempts ?? 3],
      );
    }
    if (sanctions && decisionRecordId) {
      await m.query(
        `INSERT INTO compliance_escalations (tenant_id, application_id, decision_record_id, reason_code, detail) VALUES ($1,$2,$3,'KO_SANCTIONS',$4)`,
        [TENANT_ID, id, decisionRecordId, JSON.stringify({ rule: 'sanctions', screening: { kyc: 'pass', sanctionsHit: true } })],
      );
    }
  });
  return id;
}

/**
 * Adds a Published rule-set version, based on v2, with the given authority limits (approver user id to amount), in
 * force from now (so the one before it reads as Archived). Tests use it to show that a limit follows the rule set
 * pinned to the application (ADR-003 R3).
 */
export async function createRuleSetVersion(
  dataSource: DataSource,
  version: string,
  authorityLimits: Record<string, string>,
): Promise<string> {
  const config = { ...RULESET_V2, version, authorityLimits };
  return dataSource.transaction(async (m) => {
    const [row] = await m.query(
      `INSERT INTO ruleset_versions (tenant_id, product_id, version, config, status, published_at, effective_from)
       VALUES ($1,$2,$3,$4,'published', now(), clock_timestamp()) RETURNING id`,
      [TENANT_ID, SEED_IDS.product, version, JSON.stringify(config)],
    );
    return row.id as string;
  });
}

/**
 * Moves a version's stored effective and publication dates by `ms` (negative: earlier), so a test can pass a scheduled
 * date without waiting. Intake and the service read the database clock, so this stands in for a fake clock. The guard is
 * switched off for the one transaction and on again; test use only.
 */
export async function shiftRulesetDates(dataSource: DataSource, version: string, ms: number): Promise<void> {
  if (process.env.NODE_ENV === 'production') throw new Error('shiftRulesetDates is for tests only');
  await dataSource.transaction(async (m) => {
    await m.query(`ALTER TABLE ruleset_versions DISABLE TRIGGER ruleset_versions_guard`);
    await m.query(
      `UPDATE ruleset_versions SET effective_from = effective_from + ($2 || ' milliseconds')::interval, published_at = published_at + ($2 || ' milliseconds')::interval
       WHERE version = $1 AND tenant_id = $3`,
      [version, String(ms), TENANT_ID],
    );
    await m.query(`ALTER TABLE ruleset_versions ENABLE TRIGGER ruleset_versions_guard`);
  });
}

/** Adds a tenant settings version (active) from the WhiteBank defaults and the given changes. */
export async function createTenantSettings(
  dataSource: DataSource,
  version: number,
  changes: Partial<{ productName: string; theme: Record<string, string>; locale: string; currency: string; dateStyle: string; timeZone: string }> = {},
): Promise<void> {
  const base = { productName: 'WhiteBank Lending', theme: DEFAULT_TENANT_SETTINGS.theme, locale: 'en-PH', currency: 'PHP', dateStyle: 'medium', timeZone: 'Asia/Manila', ...changes };
  await dataSource.query(
    `INSERT INTO tenant_settings (tenant_id, version, active, product_name, logo_url, theme, locale, currency, date_style, time_zone)
     VALUES ($1,$2,true,$3,NULL,$4,$5,$6,$7,$8)`,
    [TENANT_ID, version, base.productName, JSON.stringify(base.theme), base.locale, base.currency, base.dateStyle, base.timeZone],
  );
}