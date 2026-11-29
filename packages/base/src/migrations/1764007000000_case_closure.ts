import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * S2b: an offer gets an expiry time when it is made, and a withdrawn, cancelled or expired case keeps why, by whom and
 * when. All columns are nullable, so existing rows stay valid (an old offer has no expiry and never lapses, A55).
 */
export class CaseClosure1764007000000 implements MigrationInterface {
  name = 'CaseClosure1764007000000';

  async up(q: QueryRunner): Promise<void> {
    await q.query(
      `ALTER TABLE applications
         ADD COLUMN offer_expires_at timestamptz,
         ADD COLUMN closed_reason text,
         ADD COLUMN closed_by uuid REFERENCES users(id),
         ADD COLUMN closed_at timestamptz`,
    );
    await q.query(
      `CREATE INDEX applications_offer_expiry_idx ON applications (offer_expires_at) WHERE status IN ('Auto-approved', 'Approved')`,
    );
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query(`DROP INDEX IF EXISTS applications_offer_expiry_idx`);
    await q.query(`ALTER TABLE applications DROP COLUMN closed_at, DROP COLUMN closed_by, DROP COLUMN closed_reason, DROP COLUMN offer_expires_at`);
  }
}
