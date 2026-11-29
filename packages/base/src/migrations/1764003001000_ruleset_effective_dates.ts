import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * S9a (effective dates, LND-DEC-003): a version takes effect on a date. `effective_from` is the requested date while a
 * version is a Draft or In review (null: when approved) and the actual date once it is Published. Several versions may
 * now be Published at once (the one in force and scheduled ones), so the one-Published index becomes one version per
 * effective date, and the guard also refuses a change of the date after publication (ADR-005).
 */
export class RulesetEffectiveDates1764003001000 implements MigrationInterface {
  name = 'RulesetEffectiveDates1764003001000';

  async up(q: QueryRunner): Promise<void> {
    await q.query(`ALTER TABLE ruleset_versions ADD COLUMN effective_from timestamptz`);
    await q.query(`UPDATE ruleset_versions SET effective_from = COALESCE(published_at, created_at) WHERE status IN ('published','archived')`);
    await q.query(`ALTER TABLE ruleset_versions ADD CONSTRAINT ruleset_published_has_date CHECK (status <> 'published' OR effective_from IS NOT NULL)`);
    await q.query(`DROP INDEX IF EXISTS ruleset_one_published`);
    await q.query(`CREATE UNIQUE INDEX ruleset_published_effective ON ruleset_versions (tenant_id, product_id, effective_from) WHERE status = 'published'`);
    await q.query(`CREATE OR REPLACE FUNCTION ruleset_versions_guard() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN
        IF TG_OP = 'DELETE' THEN RAISE EXCEPTION 'ruleset_versions is append-only: a version cannot be deleted'; END IF;
        IF OLD.status <> 'draft' AND (NEW.config IS DISTINCT FROM OLD.config OR NEW.version <> OLD.version OR NEW.product_id <> OLD.product_id) THEN
          RAISE EXCEPTION 'ruleset_versions is append-only: a version that left Draft cannot change its values';
        END IF;
        IF OLD.status IN ('published','archived') AND NEW.effective_from IS DISTINCT FROM OLD.effective_from THEN
          RAISE EXCEPTION 'ruleset_versions is append-only: a published version cannot change its effective date';
        END IF;
        RETURN NEW;
      END $$`);
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query(`CREATE OR REPLACE FUNCTION ruleset_versions_guard() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN
        IF TG_OP = 'DELETE' THEN RAISE EXCEPTION 'ruleset_versions is append-only: a version cannot be deleted'; END IF;
        IF OLD.status <> 'draft' AND (NEW.config IS DISTINCT FROM OLD.config OR NEW.version <> OLD.version OR NEW.product_id <> OLD.product_id) THEN
          RAISE EXCEPTION 'ruleset_versions is append-only: a version that left Draft cannot change its values';
        END IF;
        RETURN NEW;
      END $$`);
    // Back to one Published version per product: keep the one in force, archive the others (scheduled ones included).
    await q.query(
      `UPDATE ruleset_versions SET status = 'archived' WHERE status = 'published' AND id NOT IN (
         SELECT DISTINCT ON (tenant_id, product_id) id FROM ruleset_versions
         WHERE status = 'published' AND effective_from <= clock_timestamp() ORDER BY tenant_id, product_id, effective_from DESC)`,
    );
    await q.query(`DROP INDEX IF EXISTS ruleset_published_effective`);
    await q.query(`ALTER TABLE ruleset_versions DROP CONSTRAINT IF EXISTS ruleset_published_has_date`);
    await q.query(`ALTER TABLE ruleset_versions DROP COLUMN IF EXISTS effective_from`);
    await q.query(`CREATE UNIQUE INDEX ruleset_one_published ON ruleset_versions (tenant_id, product_id) WHERE status = 'published'`);
  }
}
