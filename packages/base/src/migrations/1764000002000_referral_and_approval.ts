import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * S2: the offer terms next to the request, and the human decisions on a referred case. A recommendation and an
 * approval are their own rows that reference the decision record and never change it (ADR-005 R3); both are
 * append-only like `case_history` (a trigger refuses UPDATE and DELETE, ADR-005 R2) and one per application.
 * Existing applications are backfilled so booking can always read the offer. The authority limits are not a table:
 * they live in the pinned rule-set configuration (ADR-003 R3).
 */
export class ReferralAndApproval1764000002000 implements MigrationInterface {
  name = 'ReferralAndApproval1764000002000';

  async up(q: QueryRunner): Promise<void> {
    await q.query(`ALTER TABLE applications ADD COLUMN offered_amount NUMERIC(18,2), ADD COLUMN offered_tenor_months int`);
    // Applications that were already approved or beyond offered what they requested; the others have no offer yet.
    await q.query(
      `UPDATE applications SET offered_amount = amount, offered_tenor_months = tenor_months
       WHERE status IN ('Auto-approved', 'Offer accepted', 'Pending booking approval', 'Booked')`,
    );

    await q.query(`CREATE TABLE override_reason_codes (
      code text PRIMARY KEY,
      tenant_id text NOT NULL,
      label text NOT NULL)`);

    await q.query(`CREATE TABLE recommendations (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      tenant_id text NOT NULL,
      application_id uuid NOT NULL UNIQUE REFERENCES applications(id),
      decision_record_id uuid NOT NULL REFERENCES decision_records(id),
      decision text NOT NULL CHECK (decision IN ('approve', 'decline', 'counter_offer')),
      amount NUMERIC(18,2),
      tenor_months int,
      reason_code text NOT NULL REFERENCES override_reason_codes(code),
      rationale text NOT NULL,
      author_id uuid NOT NULL REFERENCES users(id),
      created_at timestamptz NOT NULL DEFAULT now(),
      CHECK (decision <> 'counter_offer' OR (amount IS NOT NULL AND tenor_months IS NOT NULL)))`);

    await q.query(`CREATE TABLE approvals (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      tenant_id text NOT NULL,
      application_id uuid NOT NULL UNIQUE REFERENCES applications(id),
      decision_record_id uuid NOT NULL REFERENCES decision_records(id),
      outcome text NOT NULL CHECK (outcome IN ('approved', 'declined', 'escalated')),
      approver_id uuid NOT NULL REFERENCES users(id),
      amount NUMERIC(18,2) NOT NULL,
      limit_amount NUMERIC(18,2) NOT NULL,
      reason_code text,
      rationale text,
      created_at timestamptz NOT NULL DEFAULT now())`);

    for (const table of ['recommendations', 'approvals']) {
      await q.query(
        `CREATE TRIGGER ${table}_append_only BEFORE UPDATE OR DELETE ON ${table} FOR EACH ROW EXECUTE FUNCTION forbid_change()`,
      );
    }
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query(`DROP TABLE IF EXISTS approvals`);
    await q.query(`DROP TABLE IF EXISTS recommendations`);
    await q.query(`DROP TABLE IF EXISTS override_reason_codes`);
    await q.query(`ALTER TABLE applications DROP COLUMN IF EXISTS offered_tenor_months, DROP COLUMN IF EXISTS offered_amount`);
  }
}