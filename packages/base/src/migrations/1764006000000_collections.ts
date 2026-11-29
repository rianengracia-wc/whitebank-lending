import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * S8a collections core (F7 steps 1 and 2). `sim_delinquent_loans` is the simulated core's daily feed, with no link to any
 * application (F1, F2 and F6 stay untouched). `collections_config` is the seeded, versioned configuration (buckets, contact
 * rules, promise limits); a version is never edited. The contact log and the case history are append-only, like
 * `case_history` (ADR-005); a promise is the only mutable row and one open promise per case is a partial unique index.
 */
export class Collections1764006000000 implements MigrationInterface {
  name = 'Collections1764006000000';

  async up(q: QueryRunner): Promise<void> {
    await q.query(`CREATE TABLE sim_delinquent_loans (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      tenant_id text NOT NULL,
      account_number text NOT NULL,
      borrower_name text NOT NULL,
      days_past_due int NOT NULL CHECK (days_past_due > 0),
      overdue_amount numeric(18,2) NOT NULL,
      outstanding_balance numeric(18,2) NOT NULL,
      source text NOT NULL DEFAULT 'seed',
      created_at timestamptz NOT NULL DEFAULT now(),
      UNIQUE (tenant_id, account_number))`);

    await q.query(`CREATE TABLE collections_config (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      tenant_id text NOT NULL,
      version text NOT NULL,
      config jsonb NOT NULL,
      created_at timestamptz NOT NULL DEFAULT now(),
      UNIQUE (tenant_id, version))`);

    await q.query(`CREATE TABLE collection_cases (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      tenant_id text NOT NULL,
      account_number text NOT NULL,
      borrower_name text NOT NULL,
      days_past_due int NOT NULL,
      bucket text NOT NULL,
      overdue_amount numeric(18,2) NOT NULL,
      outstanding_balance numeric(18,2) NOT NULL,
      status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'cured')),
      source text NOT NULL,
      config_version text NOT NULL,
      last_feed_date date NOT NULL,
      simulated boolean NOT NULL DEFAULT true,
      created_at timestamptz NOT NULL DEFAULT now(),
      updated_at timestamptz NOT NULL DEFAULT now(),
      UNIQUE (tenant_id, account_number))`);

    await q.query(`CREATE TABLE collection_contacts (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      tenant_id text NOT NULL,
      case_id uuid NOT NULL REFERENCES collection_cases(id),
      channel text NOT NULL CHECK (channel IN ('call', 'sms', 'email', 'field_visit')),
      outcome text NOT NULL CHECK (outcome IN ('no_answer', 'wrong_number', 'reached', 'promise_to_pay', 'refused_to_pay')),
      note text,
      collector_id uuid NOT NULL,
      collector_name text NOT NULL,
      occurred_at timestamptz NOT NULL,
      config_version text NOT NULL)`);
    await q.query(`CREATE INDEX collection_contacts_case_idx ON collection_contacts (case_id, occurred_at)`);

    await q.query(`CREATE TABLE collection_promises (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      tenant_id text NOT NULL,
      case_id uuid NOT NULL REFERENCES collection_cases(id),
      contact_id uuid NOT NULL REFERENCES collection_contacts(id),
      amount numeric(18,2) NOT NULL CHECK (amount > 0),
      due_date date NOT NULL,
      status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'kept', 'broken')),
      resolved_at timestamptz,
      created_at timestamptz NOT NULL DEFAULT now())`);
    await q.query(`CREATE UNIQUE INDEX collection_promises_one_open ON collection_promises (case_id) WHERE status = 'open'`);

    await q.query(`CREATE TABLE collection_case_history (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      tenant_id text NOT NULL,
      case_id uuid NOT NULL REFERENCES collection_cases(id),
      kind text NOT NULL,
      actor_type text NOT NULL,
      actor_name text NOT NULL,
      detail jsonb,
      simulated boolean NOT NULL DEFAULT true,
      created_at timestamptz NOT NULL DEFAULT clock_timestamp())`);
    await q.query(`CREATE INDEX collection_case_history_case_idx ON collection_case_history (case_id, created_at)`);

    // forbid_change() was created by the initial schema.
    for (const table of ['collection_contacts', 'collection_case_history']) {
      await q.query(`CREATE TRIGGER ${table}_append_only BEFORE UPDATE OR DELETE ON ${table} FOR EACH ROW EXECUTE FUNCTION forbid_change()`);
    }
  }

  async down(q: QueryRunner): Promise<void> {
    for (const table of ['collection_contacts', 'collection_case_history']) {
      await q.query(`DROP TRIGGER IF EXISTS ${table}_append_only ON ${table}`);
    }
    for (const table of ['collection_case_history', 'collection_promises', 'collection_contacts', 'collection_cases', 'collections_config', 'sim_delinquent_loans']) {
      await q.query(`DROP TABLE IF EXISTS ${table}`);
    }
  }
}
