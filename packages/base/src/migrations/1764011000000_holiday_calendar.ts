import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * S9c holiday calendars (LND-PLT-005). A calendar is a versioned set of holidays per tenant; the version in force is the
 * highest active one. A holiday row is never updated or deleted (the existing `forbid_change()` trigger), so a change of
 * the calendar is a new version, never an edit. `tenant_id` is text like every other table (A14). The data is a seeder.
 */
export class HolidayCalendar1764011000000 implements MigrationInterface {
  name = 'HolidayCalendar1764011000000';

  async up(q: QueryRunner): Promise<void> {
    await q.query(`CREATE TABLE holiday_calendars (
      tenant_id text NOT NULL,
      version int NOT NULL CHECK (version > 0),
      active boolean NOT NULL DEFAULT true,
      created_at timestamptz NOT NULL DEFAULT now(),
      PRIMARY KEY (tenant_id, version))`);
    await q.query(`CREATE TABLE holidays (
      tenant_id text NOT NULL,
      calendar_version int NOT NULL,
      holiday_date date NOT NULL,
      name text NOT NULL,
      kind text NOT NULL CHECK (kind IN ('regular', 'special_non_working')),
      created_at timestamptz NOT NULL DEFAULT now(),
      PRIMARY KEY (tenant_id, calendar_version, holiday_date),
      FOREIGN KEY (tenant_id, calendar_version) REFERENCES holiday_calendars (tenant_id, version))`);
    await q.query(`CREATE TRIGGER holidays_append_only BEFORE UPDATE OR DELETE ON holidays FOR EACH ROW EXECUTE FUNCTION forbid_change()`);
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query(`DROP TABLE holidays`);
    await q.query(`DROP TABLE holiday_calendars`);
  }
}
