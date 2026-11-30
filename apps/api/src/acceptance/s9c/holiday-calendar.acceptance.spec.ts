/**
 * S9c acceptance: the tenant holiday calendar (LND-PLT-005). Covers AC-HOL-01 to AC-HOL-04.
 * Extra versions and another tenant's rows are inserted by SQL; the append-only trigger is lifted only to clean them up.
 */
import { TENANT_ID } from '@whitebank/base';
import { PROBLEM, S8aCtx, boot8a, call, itDb, shutdown } from '../s8a/s8a-support';

const ROUTE = '/holiday-calendar';

describe('S9c acceptance: holiday calendar', () => {
  let ctx: S8aCtx;
  beforeAll(async () => {
    if (process.env.DATABASE_URL) ctx = await boot8a();
  });
  afterAll(() => shutdown(ctx as never));
  afterEach(async () => {
    if (!ctx) return;
    await ctx.ds.query(`ALTER TABLE holidays DISABLE TRIGGER holidays_append_only`);
    await ctx.ds.query(`DELETE FROM holidays WHERE calendar_version > 1 OR tenant_id <> $1`, [TENANT_ID]);
    await ctx.ds.query(`ALTER TABLE holidays ENABLE TRIGGER holidays_append_only`);
    await ctx.ds.query(`DELETE FROM holiday_calendars WHERE version > 1 OR tenant_id <> $1`, [TENANT_ID]);
  });

  const read = (token = ctx.tokens.paolo) => call(ctx, 'get', ROUTE, token);
  const holidayRows = async (): Promise<number> => Number((await ctx.ds.query(`SELECT count(*) AS n FROM holidays`))[0].n);

  itDb('AC-HOL-01 the calendar lists the seeded holidays', async () => {
    const res = await read();
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ version: 1, timeZone: 'Asia/Manila', simulated: true });
    const dates: string[] = res.body.holidays.map((h: { date: string }) => h.date);
    expect([...dates].sort()).toEqual(dates);
    expect(dates.some((d) => d.startsWith('2026-'))).toBe(true);
    expect(dates.some((d) => d.startsWith('2027-'))).toBe(true);
    const by = (d: string) => res.body.holidays.find((h: { date: string }) => h.date === d);
    expect(by('2026-11-30')).toEqual({ date: '2026-11-30', name: 'Bonifacio Day', kind: 'regular' });
    expect(by('2026-12-25')).toMatchObject({ name: 'Christmas Day', kind: 'regular' });
    expect(by('2026-12-24')).toMatchObject({ kind: 'special_non_working' });
  });

  itDb('AC-HOL-02 the calendar is the tenant own, at its highest active version', async () => {
    await ctx.ds.query(`INSERT INTO holiday_calendars (tenant_id, version, active) VALUES ($1, 2, true), ('bank-2', 9, true)`, [TENANT_ID]);
    await ctx.ds.query(
      `INSERT INTO holidays (tenant_id, calendar_version, holiday_date, name, kind) VALUES
       ($1, 2, '2026-06-01', 'Version Two Day', 'regular'), ('bank-2', 9, '2026-06-02', 'Other Tenant Day', 'regular')`,
      [TENANT_ID],
    );
    const res = await read();
    expect(res.body.version).toBe(2);
    expect(res.body.holidays).toEqual([{ date: '2026-06-01', name: 'Version Two Day', kind: 'regular' }]);
  });

  itDb('AC-HOL-02 an inactive higher version is not served', async () => {
    await ctx.ds.query(`INSERT INTO holiday_calendars (tenant_id, version, active) VALUES ($1, 2, false)`, [TENANT_ID]);
    expect((await read()).body.version).toBe(1);
  });

  itDb('AC-HOL-03 holiday rows cannot be updated or deleted', async () => {
    const before = await holidayRows();
    await expect(ctx.ds.query(`UPDATE holidays SET name = 'Edited' WHERE holiday_date = '2026-11-30'`)).rejects.toThrow();
    await expect(ctx.ds.query(`DELETE FROM holidays WHERE holiday_date = '2026-11-30'`)).rejects.toThrow();
    expect(await holidayRows()).toBe(before);
    expect((await read()).body.holidays.find((h: { date: string }) => h.date === '2026-11-30').name).toBe('Bonifacio Day');
  });

  itDb('AC-HOL-04 every seeded role reads the calendar and no token gets 401', async () => {
    for (const [user, token] of Object.entries(ctx.tokens)) {
      const res = await read(token);
      expect([user, res.status]).toEqual([user, 200]);
    }
    const none = await call(ctx, 'get', ROUTE);
    expect(none.status).toBe(401);
    expect(none.headers['content-type']).toMatch(PROBLEM);
  });

  itDb('AC-HOL-04 the route accepts GET only and nothing changes', async () => {
    const before = await holidayRows();
    for (const method of ['post', 'put', 'patch', 'delete'] as const) {
      const res = await call(ctx, method, ROUTE, ctx.tokens.paolo, { date: '2026-06-03', name: 'Invented', kind: 'regular' });
      expect([method, [404, 405].includes(res.status)]).toEqual([method, true]);
    }
    expect(await holidayRows()).toBe(before);
  });
});
