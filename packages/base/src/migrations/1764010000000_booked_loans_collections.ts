import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * S8b booked loans into collections. `sim_missed_installments` is the simulated core's record of installments the demo
 * operator marked missed (the core has no due dates or paid status of its own). It belongs to the simulated core, so it has
 * no foreign key to application rows, and a mark is never edited or deleted (the existing `forbid_change()` trigger).
 * A collection case from a booked loan stores its application and the missed installments; both columns are nullable, so the
 * seeded cases are unchanged.
 */
export class BookedLoansCollections1764010000000 implements MigrationInterface {
  name = 'BookedLoansCollections1764010000000';

  async up(q: QueryRunner): Promise<void> {
    await q.query(`CREATE TABLE sim_missed_installments (
      account_number text NOT NULL,
      installment int NOT NULL CHECK (installment > 0),
      due_date date NOT NULL,
      amount numeric(18,2) NOT NULL,
      marked_at timestamptz NOT NULL DEFAULT now(),
      PRIMARY KEY (account_number, installment))`);
    await q.query(
      `CREATE TRIGGER sim_missed_installments_append_only BEFORE UPDATE OR DELETE ON sim_missed_installments FOR EACH ROW EXECUTE FUNCTION forbid_change()`,
    );
    await q.query(`ALTER TABLE collection_cases ADD COLUMN application_id uuid, ADD COLUMN missed_installments jsonb`);
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query(`ALTER TABLE collection_cases DROP COLUMN IF EXISTS missed_installments, DROP COLUMN IF EXISTS application_id`);
    await q.query(`DROP TRIGGER IF EXISTS sim_missed_installments_append_only ON sim_missed_installments`);
    await q.query(`DROP TABLE IF EXISTS sim_missed_installments`);
  }
}
