import { randomUUID } from 'node:crypto';
import { DataSource } from 'typeorm';
import type { ApplicationStatus } from '@whitebank/core';
import { MARIA, RULESET_V1, SEED_IDS, TENANT_ID } from '../seed-data';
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

const TABLES = [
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
  'ruleset_versions',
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
}

/**
 * Inserts an application directly in the requested status, with its consents, a decision record, a history trail
 * and (for later statuses) the offer acceptance and the pending booking, bypassing the API. 'Booked' is reached
 * only through the booking service.
 */
export async function createApplicationInStatus(dataSource: DataSource, options: TestApplicationOptions = {}): Promise<string> {
  const status = options.status ?? 'Auto-approved';
  const amount = options.amount ?? '150000.00';
  const tenor = options.tenorMonths ?? 24;
  const createdBy = options.createdBy ?? SEED_IDS.paolo;
  const id = randomUUID();
  const accepted = ['Offer accepted', 'Pending booking approval'].includes(status);
  const outcome = status === 'Declined' ? 'decline' : status === 'Referred' ? 'refer' : 'auto_approve';

  await dataSource.transaction(async (m) => {
    await m.query(
      `INSERT INTO applications (id, tenant_id, applicant_id, product_id, ruleset_version_id, amount, tenor_months, status, created_by, offer_accepted_at, offer_accepted_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
      [id, TENANT_ID, options.applicantId ?? SEED_IDS.mariaApplicant, SEED_IDS.product, SEED_IDS.ruleSetV1, amount, tenor, status, createdBy, accepted ? new Date() : null, accepted ? createdBy : null],
    );
    for (const type of ['credit_check', 'data_processing', 'terms']) {
      await m.query(
        `INSERT INTO application_consents (tenant_id, application_id, type, granted_at, terms_version, channel) VALUES ($1,$2,$3,now(),$4,'staff')`,
        [TENANT_ID, id, type, RULESET_V1.termsVersion],
      );
    }
    if (status !== 'Submitted') {
      await m.query(
        `INSERT INTO decision_records (tenant_id, application_id, ruleset_version, scorecard_version, inputs, rule_results, score, grade, band, factor_points, reason_codes, outcome)
         VALUES ($1,$2,'v1','v1',$3,'[]',$4,$5,$6,'[]','[]',$7)`,
        [TENANT_ID, id, JSON.stringify({ customer: MARIA, application: { amount, tenorMonths: tenor } }), 742, 'A', 'approve', outcome],
      );
    }
    const trail: [ApplicationStatus | null, ApplicationStatus][] = [[null, 'Submitted']];
    if (status !== 'Submitted') trail.push(['Submitted', status === 'Referred' || status === 'Declined' ? status : 'Auto-approved']);
    if (accepted) trail.push(['Auto-approved', 'Offer accepted']);
    if (status === 'Pending booking approval') trail.push(['Offer accepted', 'Pending booking approval']);
    for (const [from, to] of trail) {
      await m.query(
        `INSERT INTO case_history (tenant_id, application_id, actor_type, actor_id, actor_name, action, from_status, to_status)
         VALUES ($1,$2,'user',$3,'Test fixture','fixture',$4,$5)`,
        [TENANT_ID, id, createdBy, from, to],
      );
    }
    if (status === 'Pending booking approval') {
      await m.query(
        `INSERT INTO booking_requests (tenant_id, application_id, status, prepared_by) VALUES ($1,$2,'pending',$3)`,
        [TENANT_ID, id, options.preparedBy ?? SEED_IDS.marco],
      );
    }
  });
  return id;
}
