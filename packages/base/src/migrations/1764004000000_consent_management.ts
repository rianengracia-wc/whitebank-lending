import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * S10b (LND-CMP-001): the text of each consent per version, and every grant or revocation as an event. Both tables
 * are append-only like `case_history` (a trigger refuses UPDATE and DELETE, ADR-005 R2). F1's `application_consents`
 * rows are not touched: a consent's status is its latest event, or that F1 row when it has no event. Texts are
 * seeded sample data, labelled simulated.
 */
export class ConsentManagement1764004000000 implements MigrationInterface {
  name = 'ConsentManagement1764004000000';

  async up(q: QueryRunner): Promise<void> {
    const types = `('credit_check', 'data_processing', 'terms', 'marketing', 'data_sharing')`;
    await q.query(`CREATE TABLE consent_texts (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      tenant_id text NOT NULL,
      type text NOT NULL CHECK (type IN ${types}),
      version text NOT NULL,
      text text NOT NULL,
      simulated boolean NOT NULL DEFAULT true,
      created_at timestamptz NOT NULL DEFAULT now(),
      UNIQUE (tenant_id, type, version))`);
    // clock_timestamp() so two events in one transaction still order; one request writes one event.
    await q.query(`CREATE TABLE consent_events (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      tenant_id text NOT NULL,
      application_id uuid NOT NULL REFERENCES applications(id),
      type text NOT NULL CHECK (type IN ${types}),
      action text NOT NULL CHECK (action IN ('granted', 'revoked')),
      terms_version text NOT NULL,
      channel text NOT NULL,
      actor_id uuid NOT NULL REFERENCES users(id),
      reason text,
      created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
      CHECK (action <> 'revoked' OR reason IS NOT NULL))`);
    await q.query(`CREATE INDEX consent_events_application_type ON consent_events (application_id, type, created_at)`);
    await q.query(`CREATE INDEX consent_events_created ON consent_events (created_at DESC)`);
    for (const table of ['consent_texts', 'consent_events']) {
      await q.query(
        `CREATE TRIGGER ${table}_append_only BEFORE UPDATE OR DELETE ON ${table} FOR EACH ROW EXECUTE FUNCTION forbid_change()`,
      );
    }
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query(`DROP TABLE IF EXISTS consent_events`);
    await q.query(`DROP TABLE IF EXISTS consent_texts`);
  }
}
