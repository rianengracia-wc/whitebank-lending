import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * S9b (decision test harness, LND-DEC-004): a test run of a rule-set version is recorded in the append-only change
 * log, so the action check also allows `test_run`. The log stays insert-only (its trigger is untouched).
 * The down migration restores the old check and only works while no `test_run` row exists: the log cannot be edited.
 */
export class RulesetTestRun1764008000000 implements MigrationInterface {
  name = 'RulesetTestRun1764008000000';

  async up(q: QueryRunner): Promise<void> {
    await q.query(`ALTER TABLE ruleset_change_log DROP CONSTRAINT IF EXISTS ruleset_change_log_action_check`);
    await q.query(
      `ALTER TABLE ruleset_change_log ADD CONSTRAINT ruleset_change_log_action_check CHECK (action IN ('draft','edit','submit','reject','publish','rollback','test_run'))`,
    );
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query(`ALTER TABLE ruleset_change_log DROP CONSTRAINT IF EXISTS ruleset_change_log_action_check`);
    await q.query(
      `ALTER TABLE ruleset_change_log ADD CONSTRAINT ruleset_change_log_action_check CHECK (action IN ('draft','edit','submit','reject','publish','rollback'))`,
    );
  }
}
