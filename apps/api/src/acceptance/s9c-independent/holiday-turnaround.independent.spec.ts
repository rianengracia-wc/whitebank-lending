/**
 * S9c independent acceptance tests: GET /holiday-calendar (AC-HOL-01 to 04) and the business-time turnaround
 * report (AC-HOL-14, 15), written from docs/acceptance/s9c-holiday-calendars.md and the frozen DTOs only.
 * Every instant and the clock are set by the test; the real date is never used.
 */
import { randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { CLOCK, SEED_IDS, TENANT_ID, createDataSource, testing } from '@whitebank/base';
import type { TurnaroundReportDto } from '@whitebank/core';
import { AppModule, configureApp } from '../../app.module';
import { signIn, testAppOptions } from '../../test-utils';

const URL_ = process.env.DATABASE_URL;
const itDb = testing.itWithDb;
const PROBLEM = /application\/problem\+json/;
type User = 'paolo' | 'rina' | 'marco' | 'ella' | 'diane' | 'demo' | 'jun';
const USERS: User[] = ['paolo', 'rina', 'marco', 'ella', 'diane', 'demo', 'jun'];
const PAOLO = 'Paolo Tan';
const RINA = 'Rina Aquino';

describe('S9c independent: holiday calendar and turnaround', () => {
  let app: INestApplication;
  let ds: DataSource;
  const tokens = {} as Record<User, string>;
  const clock: { at: Date } = { at: new Date('2026-11-23T09:00:00+08:00') };

  /** token is null for "no token" (never a default parameter, so undefined cannot send a real token). */
  const call = (method: 'get' | 'post' | 'put' | 'patch' | 'delete', path: string, token: string | null) => {
    const r = request(app.getHttpServer())[method](path);
    return token === null ? r : r.set('Authorization', `Bearer ${token}`);
  };

  beforeAll(async () => {
    if (!URL_) return;
    ds = createDataSource(URL_);
    await ds.initialize();
    await testing.resetAndSeed(ds);
    const moduleRef = await Test.createTestingModule({ imports: [AppModule.register(testAppOptions(URL_))] })
      .overrideProvider(CLOCK)
      .useValue({ now: () => clock.at })
      .compile();
    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();
    for (let i = 0; i < 100; i++) {
      if ((await request(app.getHttpServer()).get('/health')).status === 200) break;
      await new Promise((r) => setTimeout(r, 100));
    }
    for (const u of USERS) tokens[u] = await signIn(app, u);
  });
  afterAll(async () => {
    await app?.close();
    if (ds?.isInitialized) await ds.destroy();
  });

  // ---------------- calendar ----------------
  const cleanCalendars = async () => {
    await ds.query(`ALTER TABLE holidays DISABLE TRIGGER holidays_append_only`);
    await ds.query(`DELETE FROM holidays WHERE calendar_version > 1 OR tenant_id <> $1`, [TENANT_ID]);
    await ds.query(`ALTER TABLE holidays ENABLE TRIGGER holidays_append_only`);
    await ds.query(`DELETE FROM holiday_calendars WHERE version > 1 OR tenant_id <> $1`, [TENANT_ID]);
  };
  const calendar = (token: string | null) => call('get', '/holiday-calendar', token);

  describe('calendar', () => {
    afterEach(async () => {
      if (ds) await cleanCalendars();
    });

    itDb('AC-HOL-01 returns the active calendar with the seeded holidays, sorted (success)', async () => {
      const res = await calendar(tokens.paolo);
      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({ version: 1, timeZone: 'Asia/Manila', simulated: true });
      const hs = res.body.holidays as { date: string; name: string; kind: string }[];
      const dates = hs.map((h) => h.date);
      expect([...dates].sort()).toEqual(dates);
      expect(dates.some((d) => d.startsWith('2026-'))).toBe(true);
      expect(dates.some((d) => d.startsWith('2027-'))).toBe(true);
      for (const h of hs) {
        expect(h.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
        expect(['regular', 'special_non_working']).toContain(h.kind);
        expect(h.name).not.toBe('');
      }
      const by = (d: string) => hs.find((h) => h.date === d);
      expect(by('2026-11-30')).toMatchObject({ name: 'Bonifacio Day', kind: 'regular' });
      expect(by('2026-12-25')).toMatchObject({ name: 'Christmas Day', kind: 'regular' });
      expect(by('2026-12-24')?.kind).toBe('special_non_working');
    });

    itDb('AC-HOL-02 serves the highest active version of the caller tenant only (success)', async () => {
      await ds.query(`INSERT INTO holiday_calendars (tenant_id, version, active) VALUES ($1, 2, true), ('bank-2', 9, true)`, [TENANT_ID]);
      await ds.query(
        `INSERT INTO holidays (tenant_id, calendar_version, holiday_date, name, kind) VALUES
         ($1, 2, '2026-06-01', 'Version Two Day', 'regular'), ('bank-2', 9, '2026-06-02', 'Other Tenant Day', 'regular')`,
        [TENANT_ID],
      );
      const res = await calendar(tokens.paolo);
      expect(res.status).toBe(200);
      expect(res.body.version).toBe(2);
      const names = (res.body.holidays as { name: string }[]).map((h) => h.name);
      expect(names).toContain('Version Two Day');
      expect(names).not.toContain('Other Tenant Day');
      expect(names).not.toContain('Bonifacio Day'); // version 1 rows never mixed in
    });

    itDb('AC-HOL-02 an inactive higher version is not served (invalid)', async () => {
      await ds.query(`INSERT INTO holiday_calendars (tenant_id, version, active) VALUES ($1, 2, false)`, [TENANT_ID]);
      expect((await calendar(tokens.paolo)).body.version).toBe(1);
    });

    itDb('AC-HOL-03 an UPDATE or DELETE of a holiday row is rejected by the database (success)', async () => {
      const count = async () => Number((await ds.query(`SELECT count(*) AS n FROM holidays`))[0].n);
      const before = await count();
      await expect(ds.query(`UPDATE holidays SET name = 'Edited' WHERE holiday_date = '2026-11-30'`)).rejects.toThrow();
      await expect(ds.query(`DELETE FROM holidays WHERE holiday_date = '2026-11-30'`)).rejects.toThrow();
      expect(await count()).toBe(before);
      expect((await ds.query(`SELECT name FROM holidays WHERE holiday_date = '2026-11-30' AND calendar_version = 1`))[0].name).toBe('Bonifacio Day');
    });

    itDb('AC-HOL-04 every seeded role reads the calendar (success)', async () => {
      for (const u of USERS) {
        const res = await calendar(tokens[u]);
        expect([u, res.status]).toEqual([u, 200]);
      }
    });

    itDb('AC-HOL-04 no token gets 401 (unauthorized)', async () => {
      const res = await calendar(null);
      expect(res.status).toBe(401);
      expect(res.headers['content-type']).toMatch(PROBLEM);
    });

    itDb('AC-HOL-04 POST, PUT, PATCH and DELETE are refused and no row changes (unauthorized)', async () => {
      const snap = async () => ds.query(`SELECT tenant_id, calendar_version, holiday_date, name, kind FROM holidays ORDER BY 1,2,3`);
      const before = await snap();
      for (const method of ['post', 'put', 'patch', 'delete'] as const) {
        const res = await call(method, '/holiday-calendar', tokens.paolo).send({ date: '2026-01-02', name: 'X', kind: 'regular' });
        expect([method, res.status >= 400 && res.status < 500]).toEqual([method, true]);
      }
      expect(await snap()).toEqual(before);
    });
  });

  // ---------------- turnaround ----------------
  const M = (dateTime: string) => `${dateTime}+08:00`;
  type Trail = [string, string, string][]; // [to_status, actor, Manila instant]

  /** An application with Submitted at the first instant and the given history rows at explicit times. */
  async function seed(submittedAt: string, trail: Trail): Promise<string> {
    const id = randomUUID();
    const applicant = randomUUID();
    await ds.query(`INSERT INTO applicants (id, tenant_id, name, customer_id) VALUES ($1,$2,'Fixture',$3)`, [applicant, TENANT_ID, SEED_IDS.mariaCustomer]);
    await ds.query(
      `INSERT INTO applications (id, tenant_id, applicant_id, product_id, ruleset_version_id, amount, tenor_months, status, created_by)
       VALUES ($1,$2,$3,$4,$5,'100000.00',12,'Submitted',$6)`,
      [id, TENANT_ID, applicant, SEED_IDS.product, SEED_IDS.ruleSetV1, SEED_IDS.paolo],
    );
    const hist = (to: string, actor: string, ts: string) =>
      ds.query(`INSERT INTO case_history (tenant_id, application_id, actor_type, actor_name, action, to_status, created_at) VALUES ($1,$2,'user',$3,'fixture',$4,$5)`, [TENANT_ID, id, actor, to, ts]);
    await hist('Submitted', PAOLO, M(submittedAt));
    for (const [to, actor, at] of trail) await hist(to, actor, M(at));
    return id;
  }
  const referral = (from: string, to: string | null, actor = PAOLO) =>
    seed(from, [['Referred', 'System', from], ...(to ? ([['Recommended', actor, to]] as Trail) : [])]);
  /** Reads the report with the clock at `now` (Manila). */
  const report = async (now: string, token: string | null = tokens.ella): Promise<TurnaroundReportDto> => {
    clock.at = new Date(M(now));
    const res = await call('get', '/reports/turnaround', token);
    expect(res.status).toBe(200);
    return res.body;
  };
  const sla = async (now = '2026-11-23T09:00:00') => (await report(now)).stages[0].sla;

  describe('turnaround', () => {
    beforeEach(async () => {
      if (ds) await testing.resetAndSeed(ds);
    });

    itDb('AC-HOL-14 a weekend referral is 16 business hours (57600 s), overall and under the user; the body names the calendar (success)', async () => {
      await referral('2026-11-20T17:00:00', '2026-11-23T09:00:00');
      const body = await report('2026-11-24T09:00:00');
      expect(body.businessDaysOnly).toBe(true);
      expect(body.calendarVersion).toBe(1);
      expect(body.stages[0]).toMatchObject({ stage: 'referral', count: 1, medianSeconds: 57600, maxSeconds: 57600 });
      expect(body.stages[0].byUser).toEqual([{ userName: PAOLO, count: 1, medianSeconds: 57600, maxSeconds: 57600 }]);
    });

    itDb('AC-HOL-14 a holiday Monday is skipped: Fri 2026-11-27 17:00 to Tue 2026-12-01 09:00 is 57600 s (success)', async () => {
      await referral('2026-11-27T17:00:00', '2026-12-01T09:00:00');
      const s = (await report('2026-12-02T09:00:00')).stages[0];
      expect([s.medianSeconds, s.maxSeconds]).toEqual([57600, 57600]);
    });

    itDb('AC-HOL-14 an empty database still reports business days only and the calendar version (success)', async () => {
      const body = await report('2026-11-23T09:00:00');
      expect(body.businessDaysOnly).toBe(true);
      expect(body.calendarVersion).toBe(1);
      expect(body.stages).toHaveLength(3);
    });

    itDb('AC-HOL-14 the decision and booking stages are business time too (success)', async () => {
      await seed('2026-11-20T08:00:00', [
        ['Referred', 'System', '2026-11-20T08:00:00'],
        ['Recommended', PAOLO, '2026-11-20T17:00:00'],
        ['Approved', RINA, '2026-11-23T09:00:00'], // Fri 17:00 -> Mon 09:00
        ['Offer accepted', PAOLO, '2026-11-23T09:00:00'],
        ['Booked', 'Marco Bautista', '2026-11-23T09:00:00'],
      ]);
      await seed('2026-11-20T08:00:00', [
        ['Referred', 'System', '2026-11-20T08:00:00'],
        ['Recommended', PAOLO, '2026-11-20T09:00:00'],
        ['Approved', RINA, '2026-11-20T10:00:00'],
        ['Offer accepted', PAOLO, '2026-11-20T17:00:00'],
        ['Booked', 'Marco Bautista', '2026-11-23T09:00:00'], // Fri 17:00 -> Mon 09:00
      ]);
      const [, decision, booking] = (await report('2026-11-24T09:00:00')).stages;
      expect(decision).toMatchObject({ stage: 'decision', count: 2, maxSeconds: 57600 });
      expect(decision.byUser).toEqual([{ userName: RINA, count: 2, medianSeconds: 30600, maxSeconds: 57600 }]);
      expect(booking).toMatchObject({ stage: 'booking', count: 2, maxSeconds: 57600 });
    });

    itDb('AC-HOL-15 23 business hours over a weekend (more than 24 clock hours) is within target (success)', async () => {
      await referral('2026-11-20T10:00:00', '2026-11-23T09:00:00');
      expect(await sla()).toEqual({ targetSeconds: 86400, withinTarget: 1, ended: 1, openPastTarget: 0 });
    });

    itDb('AC-HOL-15 exactly 86400 s of business time is within and 86401 s is not (success)', async () => {
      await referral('2026-11-18T09:00:00', '2026-11-19T09:00:00'); // Wed to Thu, 24 h
      expect(await sla()).toMatchObject({ withinTarget: 1, ended: 1 });
      await referral('2026-11-18T09:00:00', '2026-11-19T09:00:01'); // 24 h + 1 s
      expect(await sla()).toMatchObject({ withinTarget: 1, ended: 2 });
    });

    itDb('AC-HOL-15 the boundary also holds across a weekend: 86400 s within, 86401 s not (success)', async () => {
      // Fri 17:00 to Fri midnight is 7 h; Mon 00:00 to Mon 17:00 is 17 h; total exactly 24 h.
      await referral('2026-11-20T17:00:00', '2026-11-23T17:00:00');
      expect(await sla('2026-11-24T09:00:00')).toMatchObject({ withinTarget: 1, ended: 1 });
      await referral('2026-11-20T17:00:00', '2026-11-23T17:00:01');
      expect(await sla('2026-11-24T09:00:00')).toMatchObject({ withinTarget: 1, ended: 2 });
    });

    itDb('AC-HOL-15 open since Friday 17:00 and read Monday 09:00 (16 business hours) is not past target (success)', async () => {
      await referral('2026-11-20T17:00:00', null);
      expect((await sla('2026-11-23T09:00:00'))?.openPastTarget).toBe(0);
    });

    itDb('AC-HOL-15 open since Monday 09:00 and read Tuesday 10:00 (25 business hours) is past target (success)', async () => {
      await referral('2026-11-23T09:00:00', null);
      expect((await sla('2026-11-24T10:00:00'))?.openPastTarget).toBe(1);
      expect((await sla('2026-11-24T09:00:00'))?.openPastTarget).toBe(0); // exactly 24 h is not past
    });

    itDb('AC-HOL-15 an open referral read across the holiday uses business time up to now (success)', async () => {
      await referral('2026-11-27T10:00:00', null);
      // Fri 10:00 to Tue 2026-12-01 09:00 is 14 h + 9 h = 23 h: not past; at 11:00 it is 25 h: past.
      expect((await sla('2026-12-01T09:00:00'))?.openPastTarget).toBe(0);
      expect((await sla('2026-12-01T11:00:00'))?.openPastTarget).toBe(1);
    });

    itDb('AC-HOL-15 an invalid range is still a 400 problem (invalid)', async () => {
      const res = await call('get', '/reports/turnaround?from=2026-03-31&to=2026-03-01', tokens.ella);
      expect(res.status).toBe(400);
      expect(res.headers['content-type']).toMatch(PROBLEM);
    });

    itDb('AC-HOL-14 only the supervisor reads the turnaround; other roles 403, no token 401 (unauthorized)', async () => {
      for (const u of USERS) {
        const res = await call('get', '/reports/turnaround', tokens[u]);
        expect([u, res.status]).toEqual([u, u === 'ella' ? 200 : 403]);
      }
      const none = await call('get', '/reports/turnaround', null);
      expect(none.status).toBe(401);
      expect(none.headers['content-type']).toMatch(PROBLEM);
    });
  });
});
