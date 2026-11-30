import { MigrationInterface, QueryRunner } from 'typeorm';

/** Versioned tenant branding and localisation (LND-PLT-003): one row per version, the highest active version is served. */
export class TenantSettings1764000003000 implements MigrationInterface {
  name = 'TenantSettings1764000003000';

  async up(q: QueryRunner): Promise<void> {
    await q.query(`CREATE TABLE tenant_settings (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      tenant_id text NOT NULL,
      version int NOT NULL,
      active boolean NOT NULL DEFAULT true,
      product_name text NOT NULL,
      logo_url text,
      theme jsonb NOT NULL,
      locale text NOT NULL,
      currency text NOT NULL,
      date_style text NOT NULL,
      time_zone text NOT NULL,
      created_at timestamptz NOT NULL DEFAULT now(),
      UNIQUE (tenant_id, version))`);
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query(`DROP TABLE IF EXISTS tenant_settings`);
  }
}