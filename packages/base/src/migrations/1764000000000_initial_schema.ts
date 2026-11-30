import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * The S1 schema (file naming: <timestamp>_<snake_case_name>.ts; the class is <PascalName><timestamp>, which TypeORM requires). `case_history` and `decision_records` are append-only: a trigger raises an error on any UPDATE
 * or DELETE, in addition to there being no route or method that changes them (ADR-005 R2). Idempotency keys are
 * unique per tenant, and an application can be booked once.
 */
export class InitialSchema1764000000000 implements MigrationInterface {
  name = 'InitialSchema1764000000000';

  async up(q: QueryRunner): Promise<void> {
    await q.query(`CREATE TABLE users (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      tenant_id text NOT NULL,
      username text NOT NULL,
      full_name text NOT NULL,
      role text NOT NULL,
      password_hash text NOT NULL,
      created_at timestamptz NOT NULL DEFAULT now(),
      UNIQUE (tenant_id, username))`);
    await q.query(`CREATE TABLE products (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      tenant_id text NOT NULL,
      code text NOT NULL,
      name text NOT NULL,
      min_amount numeric(18,2) NOT NULL,
      max_amount numeric(18,2) NOT NULL,
      min_tenor_months int NOT NULL,
      max_tenor_months int NOT NULL,
      annual_rate numeric(7,4) NOT NULL,
      created_at timestamptz NOT NULL DEFAULT now(),
      UNIQUE (tenant_id, code))`);
    await q.query(`CREATE TABLE ruleset_versions (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      tenant_id text NOT NULL,
      product_id uuid NOT NULL REFERENCES products(id),
      version text NOT NULL,
      config jsonb NOT NULL,
      created_at timestamptz NOT NULL DEFAULT now(),
      UNIQUE (tenant_id, product_id, version))`);
    await q.query(`CREATE TABLE sim_customers (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      tenant_id text NOT NULL,
      name text NOT NULL,
      date_of_birth date NOT NULL,
      monthly_income numeric(18,2) NOT NULL,
      employment_years int NOT NULL)`);
    await q.query(`CREATE TABLE applicants (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      tenant_id text NOT NULL,
      name text NOT NULL,
      customer_id uuid NOT NULL REFERENCES sim_customers(id),
      created_at timestamptz NOT NULL DEFAULT now())`);
    await q.query(`CREATE TABLE applications (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      tenant_id text NOT NULL,
      applicant_id uuid NOT NULL REFERENCES applicants(id),
      product_id uuid NOT NULL REFERENCES products(id),
      ruleset_version_id uuid NOT NULL REFERENCES ruleset_versions(id),
      amount numeric(18,2) NOT NULL,
      tenor_months int NOT NULL,
      status text NOT NULL,
      created_by uuid NOT NULL REFERENCES users(id),
      created_at timestamptz NOT NULL DEFAULT now(),
      updated_at timestamptz NOT NULL DEFAULT now(),
      offer_accepted_at timestamptz,
      offer_accepted_by uuid REFERENCES users(id))`);
    await q.query(`CREATE INDEX applications_applicant_product ON applications (applicant_id, product_id)`);
    await q.query(`CREATE TABLE application_consents (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      tenant_id text NOT NULL,
      application_id uuid NOT NULL REFERENCES applications(id),
      type text NOT NULL,
      granted_at timestamptz NOT NULL,
      terms_version text NOT NULL,
      channel text NOT NULL,
      UNIQUE (application_id, type))`);
    await q.query(`CREATE TABLE check_results (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      tenant_id text NOT NULL,
      application_id uuid NOT NULL REFERENCES applications(id),
      kind text NOT NULL,
      result jsonb NOT NULL,
      raw jsonb NOT NULL,
      simulated boolean NOT NULL DEFAULT true,
      created_at timestamptz NOT NULL DEFAULT now())`);
    await q.query(`CREATE TABLE decision_records (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      tenant_id text NOT NULL,
      application_id uuid NOT NULL UNIQUE REFERENCES applications(id),
      ruleset_version text NOT NULL,
      scorecard_version text NOT NULL,
      inputs jsonb NOT NULL,
      rule_results jsonb NOT NULL,
      score int,
      grade text,
      band text,
      factor_points jsonb,
      reason_codes jsonb NOT NULL,
      outcome text NOT NULL,
      simulated boolean NOT NULL DEFAULT true,
      created_at timestamptz NOT NULL DEFAULT now())`);
    await q.query(`CREATE TABLE case_history (
      id bigserial PRIMARY KEY,
      tenant_id text NOT NULL,
      application_id uuid NOT NULL REFERENCES applications(id),
      actor_type text NOT NULL,
      actor_id uuid,
      actor_name text NOT NULL,
      action text NOT NULL,
      from_status text,
      to_status text,
      note jsonb,
      simulated boolean NOT NULL DEFAULT false,
      created_at timestamptz NOT NULL DEFAULT now())`);
    await q.query(`CREATE INDEX case_history_application ON case_history (application_id, id)`);
    await q.query(`CREATE TABLE booking_requests (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      tenant_id text NOT NULL,
      application_id uuid NOT NULL UNIQUE REFERENCES applications(id),
      status text NOT NULL,
      prepared_by uuid NOT NULL REFERENCES users(id),
      prepared_at timestamptz NOT NULL DEFAULT now(),
      approved_by uuid REFERENCES users(id),
      approved_at timestamptz,
      idempotency_key text,
      loan_account_number text)`);
    await q.query(
      `CREATE UNIQUE INDEX booking_requests_key ON booking_requests (tenant_id, idempotency_key) WHERE idempotency_key IS NOT NULL`,
    );
    await q.query(`CREATE TABLE sim_loan_accounts (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      tenant_id text NOT NULL,
      idempotency_key text NOT NULL,
      application_id uuid NOT NULL,
      account_number text NOT NULL UNIQUE,
      principal numeric(18,2) NOT NULL,
      tenor_months int NOT NULL,
      annual_rate numeric(7,4) NOT NULL,
      total_interest numeric(18,2) NOT NULL,
      total_paid numeric(18,2) NOT NULL,
      created_at timestamptz NOT NULL DEFAULT now(),
      UNIQUE (tenant_id, idempotency_key))`);
    await q.query(`CREATE TABLE sim_schedule_rows (
      account_id uuid NOT NULL REFERENCES sim_loan_accounts(id),
      number int NOT NULL,
      instalment numeric(18,2) NOT NULL,
      interest numeric(18,2) NOT NULL,
      principal numeric(18,2) NOT NULL,
      balance numeric(18,2) NOT NULL,
      PRIMARY KEY (account_id, number))`);
    await q.query(`CREATE TABLE sim_disbursements (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      tenant_id text NOT NULL,
      idempotency_key text NOT NULL,
      application_id uuid NOT NULL,
      account_number text NOT NULL,
      amount numeric(18,2) NOT NULL,
      status text NOT NULL,
      created_at timestamptz NOT NULL DEFAULT now(),
      UNIQUE (tenant_id, idempotency_key))`);

    await q.query(`CREATE FUNCTION forbid_change() RETURNS trigger AS $$
      BEGIN
        RAISE EXCEPTION '% is append-only: % is not allowed', TG_TABLE_NAME, TG_OP;
      END;
      $$ LANGUAGE plpgsql`);
    for (const table of ['case_history', 'decision_records']) {
      await q.query(
        `CREATE TRIGGER ${table}_append_only BEFORE UPDATE OR DELETE ON ${table} FOR EACH ROW EXECUTE FUNCTION forbid_change()`,
      );
    }
  }

  async down(q: QueryRunner): Promise<void> {
    for (const table of ['case_history', 'decision_records']) {
      await q.query(`DROP TRIGGER IF EXISTS ${table}_append_only ON ${table}`);
    }
    await q.query(`DROP FUNCTION IF EXISTS forbid_change()`);
    for (const table of [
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
    ]) {
      await q.query(`DROP TABLE IF EXISTS ${table}`);
    }
  }
}
