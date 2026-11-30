import { MigrationInterface, QueryRunner } from 'typeorm';

/** The simulated core holds at most one loan account and one disbursement per application (ADR-004 R2). */
export class OneCoreRecordPerApplication1764000001000 implements MigrationInterface {
  name = 'OneCoreRecordPerApplication1764000001000';

  async up(q: QueryRunner): Promise<void> {
    await q.query(`ALTER TABLE sim_loan_accounts ADD CONSTRAINT sim_loan_accounts_application_unique UNIQUE (application_id)`);
    await q.query(`ALTER TABLE sim_disbursements ADD CONSTRAINT sim_disbursements_application_unique UNIQUE (application_id)`);
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query(`ALTER TABLE sim_disbursements DROP CONSTRAINT IF EXISTS sim_disbursements_application_unique`);
    await q.query(`ALTER TABLE sim_loan_accounts DROP CONSTRAINT IF EXISTS sim_loan_accounts_application_unique`);
  }
}