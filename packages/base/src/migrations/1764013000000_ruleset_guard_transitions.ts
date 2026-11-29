import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * S9a fixes (LND-NFR-011, ADR-005): the guard also keeps the review state machine and the audit columns. A version may
 * go draft to in_review, in_review to draft or published, published to archived, and nothing else; the maker, the
 * approver and the publication time cannot change once set. Without this a Published version could be set back to
 * Draft in SQL and then edited. Everything the earlier guard refused is still refused.
 */
export class RulesetGuardTransitions1764013000000 implements MigrationInterface {
  name = 'RulesetGuardTransitions1764013000000';

  async up(q: QueryRunner): Promise<void> {
    await q.query(`CREATE OR REPLACE FUNCTION ruleset_versions_guard() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN
        IF TG_OP = 'DELETE' THEN RAISE EXCEPTION 'ruleset_versions is append-only: a version cannot be deleted'; END IF;
        IF OLD.status <> 'draft' AND (NEW.config IS DISTINCT FROM OLD.config OR NEW.version <> OLD.version OR NEW.product_id <> OLD.product_id) THEN
          RAISE EXCEPTION 'ruleset_versions is append-only: a version that left Draft cannot change its values';
        END IF;
        IF OLD.status IN ('published','archived') AND NEW.effective_from IS DISTINCT FROM OLD.effective_from THEN
          RAISE EXCEPTION 'ruleset_versions is append-only: a published version cannot change its effective date';
        END IF;
        IF NEW.status <> OLD.status AND NOT (
          (OLD.status = 'draft' AND NEW.status = 'in_review') OR
          (OLD.status = 'in_review' AND NEW.status IN ('draft','published')) OR
          (OLD.status = 'published' AND NEW.status = 'archived')) THEN
          RAISE EXCEPTION 'ruleset_versions is append-only: a version cannot go from % to %', OLD.status, NEW.status;
        END IF;
        IF (OLD.drafted_by IS NOT NULL AND NEW.drafted_by IS DISTINCT FROM OLD.drafted_by)
           OR (OLD.approved_by IS NOT NULL AND NEW.approved_by IS DISTINCT FROM OLD.approved_by)
           OR (OLD.published_at IS NOT NULL AND NEW.published_at IS DISTINCT FROM OLD.published_at) THEN
          RAISE EXCEPTION 'ruleset_versions is append-only: the maker, the approver and the publication time cannot change once set';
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
        IF OLD.status IN ('published','archived') AND NEW.effective_from IS DISTINCT FROM OLD.effective_from THEN
          RAISE EXCEPTION 'ruleset_versions is append-only: a published version cannot change its effective date';
        END IF;
        RETURN NEW;
      END $$`);
  }
}
