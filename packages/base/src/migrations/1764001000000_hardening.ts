import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * S3: a sanctions decline is escalated to Compliance (one append-only row per application, like `case_history`, so a
 * case cannot be un-escalated, ADR-005 R2) and a booking request remembers how its attempts went, so the exception
 * queue and the retry can read them. New columns are defaulted or nullable, so existing rows stay valid.
 */
export class Hardening1764001000000 implements MigrationInterface {
  name = 'Hardening1764001000000';

  async up(q: QueryRunner): Promise<void> {
    await q.query(`CREATE TABLE compliance_escalations (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      tenant_id text NOT NULL,
      application_id uuid NOT NULL UNIQUE REFERENCES applications(id),
      decision_record_id uuid NOT NULL REFERENCES decision_records(id),
      reason_code text NOT NULL,
      detail jsonb NOT NULL,
      created_at timestamptz NOT NULL DEFAULT now())`);
    await q.query(
      `CREATE TRIGGER compliance_escalations_append_only BEFORE UPDATE OR DELETE ON compliance_escalations FOR EACH ROW EXECUTE FUNCTION forbid_change()`,
    );
    await q.query(
      `ALTER TABLE booking_requests
         ADD COLUMN attempts int NOT NULL DEFAULT 0,
         ADD COLUMN last_failure_reason text,
         ADD COLUMN last_attempt_at timestamptz`,
    );
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query(`ALTER TABLE booking_requests DROP COLUMN IF EXISTS last_attempt_at, DROP COLUMN IF EXISTS last_failure_reason, DROP COLUMN IF EXISTS attempts`);
    await q.query(`DROP TABLE IF EXISTS compliance_escalations`);
  }
}
