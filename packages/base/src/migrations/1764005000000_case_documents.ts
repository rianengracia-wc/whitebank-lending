import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * S5a: case documents. The checklist and retention rules are seeded configuration; the requirement rows, the bytes,
 * the versions and the reviews are append-only (the database refuses UPDATE and DELETE, like `case_history`, ADR-005),
 * so a new version never overwrites an earlier one (LND-DOC-006).
 */
export class CaseDocuments1764005000000 implements MigrationInterface {
  name = 'CaseDocuments1764005000000';

  private static readonly APPEND_ONLY = ['case_document_requirements', 'document_blobs', 'document_versions', 'document_reviews'];

  async up(q: QueryRunner): Promise<void> {
    await q.query(`CREATE TABLE document_checklists (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      tenant_id text NOT NULL,
      product_id uuid NOT NULL REFERENCES products(id),
      version text NOT NULL,
      items jsonb NOT NULL,
      created_at timestamptz NOT NULL DEFAULT now(),
      UNIQUE (product_id, version))`);
    await q.query(`CREATE TABLE document_retention_rules (
      document_type text PRIMARY KEY,
      tenant_id text NOT NULL,
      years int NOT NULL CHECK (years > 0))`);
    await q.query(`CREATE TABLE case_document_requirements (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      tenant_id text NOT NULL,
      application_id uuid NOT NULL REFERENCES applications(id),
      checklist_version text NOT NULL,
      document_type text NOT NULL,
      label text NOT NULL,
      created_at timestamptz NOT NULL DEFAULT now(),
      UNIQUE (application_id, document_type))`);
    await q.query(`CREATE TABLE document_blobs (
      storage_key text PRIMARY KEY,
      tenant_id text NOT NULL,
      content bytea NOT NULL,
      size_bytes int NOT NULL,
      sha256 text NOT NULL,
      created_at timestamptz NOT NULL DEFAULT now())`);
    await q.query(`CREATE TABLE document_versions (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      tenant_id text NOT NULL,
      application_id uuid NOT NULL REFERENCES applications(id),
      document_type text NOT NULL,
      version int NOT NULL CHECK (version > 0),
      file_name text NOT NULL,
      media_type text NOT NULL,
      size_bytes int NOT NULL,
      sha256 text NOT NULL,
      storage_key text NOT NULL REFERENCES document_blobs(storage_key),
      scan_verdict text NOT NULL,
      scan_simulated boolean NOT NULL,
      uploaded_by uuid NOT NULL REFERENCES users(id),
      uploaded_by_name text NOT NULL,
      retain_until timestamptz NOT NULL,
      created_at timestamptz NOT NULL DEFAULT now(),
      UNIQUE (application_id, document_type, version))`);
    await q.query(`CREATE TABLE document_reviews (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      tenant_id text NOT NULL,
      application_id uuid NOT NULL REFERENCES applications(id),
      version_id uuid NOT NULL REFERENCES document_versions(id),
      decision text NOT NULL CHECK (decision IN ('verified','rejected')),
      reason text,
      reviewer_id uuid NOT NULL REFERENCES users(id),
      reviewer_name text NOT NULL,
      created_at timestamptz NOT NULL DEFAULT now())`);
    for (const table of CaseDocuments1764005000000.APPEND_ONLY) {
      await q.query(
        `CREATE TRIGGER ${table}_append_only BEFORE UPDATE OR DELETE ON ${table} FOR EACH ROW EXECUTE FUNCTION forbid_change()`,
      );
    }
  }

  async down(q: QueryRunner): Promise<void> {
    for (const table of ['document_reviews', 'document_versions', 'document_blobs', 'case_document_requirements', 'document_retention_rules', 'document_checklists']) {
      await q.query(`DROP TABLE IF EXISTS ${table}`);
    }
  }
}
