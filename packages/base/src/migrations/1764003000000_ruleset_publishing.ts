import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * S9a: a rule-set version gets a review state and an author, exactly one version per product is Published, and every
 * step is appended to a log that cannot be changed (like `case_history`, ADR-005 R2). Rows that exist already keep
 * working: the newest is Published, the older ones Archived, which is what intake used to pick.
 */
export class RulesetPublishing1764003000000 implements MigrationInterface {
  name = 'RulesetPublishing1764003000000';

  async up(q: QueryRunner): Promise<void> {
    await q.query(
      `ALTER TABLE ruleset_versions
         ADD COLUMN status text NOT NULL DEFAULT 'archived' CHECK (status IN ('draft','in_review','published','archived')),
         ADD COLUMN drafted_by uuid REFERENCES users(id),
         ADD COLUMN approved_by uuid REFERENCES users(id),
         ADD COLUMN published_at timestamptz,
         ADD COLUMN rejection_reason text,
         ADD COLUMN based_on_version text`,
    );
    await q.query(
      `UPDATE ruleset_versions SET status = 'published', published_at = created_at
       WHERE id IN (SELECT DISTINCT ON (tenant_id, product_id) id FROM ruleset_versions ORDER BY tenant_id, product_id, created_at DESC, version DESC)`,
    );
    await q.query(`ALTER TABLE ruleset_versions ALTER COLUMN status SET DEFAULT 'draft'`);
    await q.query(`CREATE UNIQUE INDEX ruleset_one_published ON ruleset_versions (tenant_id, product_id) WHERE status = 'published'`);
    // A decision replays against its stored version, so a version that has left Draft keeps its values and is never removed (ADR-005).
    await q.query(`CREATE FUNCTION ruleset_versions_guard() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN
        IF TG_OP = 'DELETE' THEN RAISE EXCEPTION 'ruleset_versions is append-only: a version cannot be deleted'; END IF;
        IF OLD.status <> 'draft' AND (NEW.config IS DISTINCT FROM OLD.config OR NEW.version <> OLD.version OR NEW.product_id <> OLD.product_id) THEN
          RAISE EXCEPTION 'ruleset_versions is append-only: a version that left Draft cannot change its values';
        END IF;
        RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
      END $$`);
    await q.query(`CREATE TRIGGER ruleset_versions_guard BEFORE UPDATE OR DELETE ON ruleset_versions FOR EACH ROW EXECUTE FUNCTION ruleset_versions_guard()`);
    await q.query(`CREATE TABLE ruleset_change_log (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      tenant_id text NOT NULL,
      ruleset_version_id uuid NOT NULL REFERENCES ruleset_versions(id),
      action text NOT NULL CHECK (action IN ('draft','edit','submit','reject','publish','rollback')),
      actor_id uuid NOT NULL REFERENCES users(id),
      note text,
      created_at timestamptz NOT NULL DEFAULT clock_timestamp())`);
    await q.query(`CREATE TRIGGER ruleset_change_log_append_only BEFORE UPDATE OR DELETE ON ruleset_change_log FOR EACH ROW EXECUTE FUNCTION forbid_change()`);
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query(`DROP TABLE IF EXISTS ruleset_change_log`);
    await q.query(`DROP TRIGGER IF EXISTS ruleset_versions_guard ON ruleset_versions`);
    await q.query(`DROP FUNCTION IF EXISTS ruleset_versions_guard()`);
    await q.query(`DROP INDEX IF EXISTS ruleset_one_published`);
    await q.query(
      `ALTER TABLE ruleset_versions DROP COLUMN IF EXISTS based_on_version, DROP COLUMN IF EXISTS rejection_reason, DROP COLUMN IF EXISTS published_at,
         DROP COLUMN IF EXISTS approved_by, DROP COLUMN IF EXISTS drafted_by, DROP COLUMN IF EXISTS status`,
    );
  }
}
