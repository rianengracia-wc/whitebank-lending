import { MigrationInterface, QueryRunner } from 'typeorm';

/** Records which seeders have run (like the migrations table does for migrations), so a seed run skips them. */
export class Seeders1764002000000 implements MigrationInterface {
  name = 'Seeders1764002000000';

  async up(q: QueryRunner): Promise<void> {
    await q.query(`CREATE TABLE seeders (
      name text PRIMARY KEY,
      ran_at timestamptz NOT NULL DEFAULT now())`);
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query(`DROP TABLE IF EXISTS seeders`);
  }
}
