import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * S5b: one income check per proof of income version, the SIMULATED OCR's reading against the declared income. Append-only
 * (the database refuses UPDATE and DELETE, ADR-005): the raised trigger is derived from these rows, so nothing else is kept.
 */
export class IncomeChecks1764009000000 implements MigrationInterface {
  name = 'IncomeChecks1764009000000';

  async up(q: QueryRunner): Promise<void> {
    await q.query(`CREATE TABLE income_checks (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      tenant_id text NOT NULL,
      application_id uuid NOT NULL REFERENCES applications(id),
      version_id uuid NOT NULL UNIQUE REFERENCES document_versions(id),
      outcome text NOT NULL CHECK (outcome IN ('matches','mismatch','not_read','unavailable')),
      stated_monthly_income numeric(18,2),
      declared_monthly_income numeric(18,2) NOT NULL,
      difference numeric(18,2),
      tolerance_percent smallint NOT NULL,
      simulated boolean NOT NULL DEFAULT true,
      created_at timestamptz NOT NULL DEFAULT now())`);
    await q.query(`CREATE INDEX income_checks_application_idx ON income_checks (application_id)`);
    await q.query(`CREATE TRIGGER income_checks_append_only BEFORE UPDATE OR DELETE ON income_checks FOR EACH ROW EXECUTE FUNCTION forbid_change()`);
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query(`DROP TABLE IF EXISTS income_checks`);
  }
}
