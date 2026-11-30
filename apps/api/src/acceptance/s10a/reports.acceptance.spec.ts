/**
 * S10a acceptance: the supervisor reports.
 * Covers: AC-RPT-01, 02, 03, 04, 05, 06, 07, 08, 09, 10 and AC-CMP-05.
 * Rows are seeded directly (case history with explicit timestamps), so the reports are tested against known data.
 */
import { randomUUID } from 'node:crypto';
import { SEED_IDS, TENANT_ID, systemClock, testing } from '@whitebank/base';
import { PROBLEM, S3Ctx, ALL_USERS, boot3, call, itDb, newApplicant, shutdown } from '../s3/s3-support';

const T0 = new Date('2026-03-10T09:00:00Z');
const PAOLO = 'Paolo Tan';
const RINA = 'Rina Aquino';
const ROUTES = ['/reports/funnel', '/reports/turnaround', '/reports/decision-mix'];
const MAR = '?from=2026-03-01&to=2026-03-31';

interface Seed {
  at?: Date;
  outcome?: 'auto_approve' | 'decline' | 'refer' | null;
  codes?: { code: string; staffText: string; borrowerText: string }[];
  /** [to_status, actor, seconds after the Submitted entry] */
  trail?: [string, string, number][];
  recommended?: boolean;
  escalated?: boolean;
}

describe('S10a acceptance: reports', () => {
  let ctx: S3Ctx;
  beforeAll(async () => {
    if (process.env.DATABASE_URL) ctx = await boot3();
  });
  beforeEach(async () => {
    if (ctx) await testing.resetAndSeed(ctx.ds);
  });
  afterAll(() => shutdown(ctx));

  async function seed(s: Seed = {}): Promise<string> {
    const at = s.at ?? T0;
    const id = randomUUID();
    const applicant = await newApplicant(ctx);
    const q = (sql: string, p: unknown[]) => ctx.ds.query(sql, p);
    await q(
      `INSERT INTO applications (id, tenant_id, applicant_id, product_id, ruleset_version_id, amount, tenor_months, status, created_by)
       VALUES ($1,$2,$3,$4,$5,'100000.00',12,'Submitted',$6)`,
      [id, TENANT_ID, applicant, SEED_IDS.product, SEED_IDS.ruleSetV1, SEED_IDS.paolo],
    );
    const hist = (to: string | null, actor: string, ts: Date) =>
      q(`INSERT INTO case_history (tenant_id, application_id, actor_type, actor_name, action, to_status, created_at) VALUES ($1,$2,'user',$3,'fixture',$4,$5)`, [TENANT_ID, id, actor, to, ts]);
    await hist('Submitted', PAOLO, at);
    for (const [to, actor, secs] of s.trail ?? []) await hist(to, actor, new Date(at.getTime() + secs * 1000));
    let recordId: string | null = null;
    if (s.outcome) {
      const [row] = await q(
        `INSERT INTO decision_records (tenant_id, application_id, ruleset_version, scorecard_version, inputs, rule_results, reason_codes, outcome, created_at)
         VALUES ($1,$2,'v1','v1','{}','[]',$3,$4,$5) RETURNING id`,
        [TENANT_ID, id, JSON.stringify(s.codes ?? []), s.outcome, at],
      );
      recordId = row.id;
    }
    if (s.recommended && recordId) {
      await q(
        `INSERT INTO recommendations (tenant_id, application_id, decision_record_id, decision, reason_code, rationale, author_id)
         VALUES ($1,$2,$3,'approve','OV_MITIGATING_FACTORS','Fixture rationale for the test',$4)`,
        [TENANT_ID, id, recordId, SEED_IDS.paolo],
      );
    }
    if (s.escalated && recordId) {
      await q(`INSERT INTO compliance_escalations (tenant_id, application_id, decision_record_id, reason_code, detail) VALUES ($1,$2,$3,'KO_SANCTIONS','{}')`, [TENANT_ID, id, recordId]);
    }
    return id;
  }

  const get = async (path: string, user: 'ella' | 'paolo' = 'ella') => (await call(ctx, 'get', path, ctx.tokens[user])).body;
  const thin = { code: 'RF_THIN_FILE', staffText: 'Thin credit file', borrowerText: 'Needs review' };

  // ---- funnel ----
  itDb('AC-RPT-01 the funnel counts applications by the stages their history reached, for the date range', async () => {
    await seed({ outcome: 'auto_approve', trail: [['Auto-approved', 'System', 1], ['Offer accepted', PAOLO, 60], ['Booked', 'System', 120]] });
    await seed({ outcome: 'refer', trail: [['Referred', 'System', 1], ['Recommended', PAOLO, 100], ['Approved', RINA, 200]] });
    await seed({ outcome: 'decline', trail: [['Declined', 'System', 1]] });
    await seed({ at: new Date('2026-03-31T23:59:59Z'), outcome: 'decline', trail: [['Declined', 'System', 1]] }); // last second of `to`
    await seed({ at: new Date('2026-04-01T00:00:00Z') }); // outside
    await seed({ at: new Date('2026-02-28T23:59:59Z') }); // outside
    const body = await get(`/reports/funnel${MAR}`);
    expect(body).toMatchObject({ from: '2026-03-01', to: '2026-03-31' });
    expect(body.rows).toHaveLength(1);
    expect(body.rows[0]).toMatchObject({ productCode: 'PL', submitted: 4, referred: 1, approved: 2, declined: 2, booked: 1 });
    expect(body.totals).toEqual({ submitted: 4, referred: 1, approved: 2, declined: 2, booked: 1 });
    const all = await get('/reports/funnel'); // no range: all time
    expect(all.totals.submitted).toBe(6);
  });

  itDb('AC-RPT-03 an empty range returns zero counts, not an error', async () => {
    const res = await call(ctx, 'get', '/reports/funnel?from=2020-01-01&to=2020-01-31', ctx.tokens.ella);
    expect(res.status).toBe(200);
    expect(res.body.totals).toEqual({ submitted: 0, referred: 0, approved: 0, declined: 0, booked: 0 });
    expect(res.body.rows).toEqual([]);
  });

  // ---- range validation ----
  const BAD = ['from=2026-03-31&to=2026-03-01', 'from=yesterday', 'to=2026-13-01', 'from=2026-02-30', 'from=2026-3-1', 'to=2026-03-01T00:00:00Z'];
  for (const route of ROUTES) {
    itDb(`AC-RPT-02 ${route} rejects an invalid range with a 400 problem`, async () => {
      for (const qs of BAD) {
        const res = await call(ctx, 'get', `${route}?${qs}`, ctx.tokens.ella);
        expect([qs, res.status]).toEqual([qs, 400]);
        expect(res.headers['content-type']).toMatch(PROBLEM);
        expect(String(res.body.detail ?? '')).not.toBe('');
      }
      expect((await call(ctx, 'get', `${route}?from=2026-03-01`, ctx.tokens.ella)).status).toBe(200); // either bound is optional
    });
  }

  // ---- turnaround ----
  itDb('AC-RPT-04 turnaround gives the median and maximum per stage and per ending user; a stage without a target has no sla', async () => {
    await seed({ trail: [['Referred', 'System', 0], ['Recommended', PAOLO, 3600]] });
    await seed({ trail: [['Referred', 'System', 0], ['Recommended', PAOLO, 7200]] });
    await seed({ trail: [['Referred', 'System', 0], ['Recommended', RINA, 10800], ['Approved', RINA, 10800 + 600], ['Offer accepted', PAOLO, 10800 + 700], ['Booked', 'Marco Bautista', 10800 + 1000]] });
    await seed({ trail: [['Referred', 'System', 0]] }); // not completed: excluded
    const body = await get(`/reports/turnaround${MAR}`);
    expect(body.stages.map((s: { stage: string }) => s.stage)).toEqual(['referral', 'decision', 'booking']);
    const [referral, decision, booking] = body.stages;
    expect(referral).toMatchObject({ count: 3, medianSeconds: 7200, maxSeconds: 10800 });
    expect(referral.byUser).toEqual([
      { userName: PAOLO, count: 2, medianSeconds: 5400, maxSeconds: 7200 },
      { userName: RINA, count: 1, medianSeconds: 10800, maxSeconds: 10800 },
    ]);
    expect(decision).toMatchObject({ count: 1, medianSeconds: 600, maxSeconds: 600 });
    expect(decision.byUser).toEqual([{ userName: RINA, count: 1, medianSeconds: 600, maxSeconds: 600 }]);
    expect(booking).toMatchObject({ count: 1, medianSeconds: 300, maxSeconds: 300 });
    expect(referral.sla).toBeDefined();
    expect(decision.sla).toBeUndefined();
    expect(booking.sla).toBeUndefined();
  });

  itDb('AC-RPT-04 with no data every stage is present with zero figures', async () => {
    const body = await get('/reports/turnaround');
    expect(body.stages).toHaveLength(3);
    for (const s of body.stages) expect(s).toMatchObject({ count: 0, medianSeconds: 0, maxSeconds: 0, byUser: [] });
  });

  itDb('AC-RPT-05 the referral SLA counts 24 h as within, 24 h + 1 s as not, and open referrals past 24 h', async () => {
    // Business time depends on the weekday, so the clock is fixed on a Wednesday (S9c, AC-HOL-18); the expectations are the s10a ones.
    const now = new Date('2026-11-18T12:00:00+08:00').getTime();
    const clock = jest.spyOn(systemClock, 'now').mockReturnValue(new Date(now));
    await seed({ trail: [['Referred', 'System', 0], ['Recommended', PAOLO, 86400]] }); // exactly 24 h: within
    await seed({ trail: [['Referred', 'System', 0], ['Recommended', PAOLO, 86401]] }); // 24 h + 1 s: not within
    await seed({ trail: [['Referred', 'System', 0], ['Recommended', PAOLO, 600]] });
    await seed({ at: new Date(now - 25 * 3600_000), trail: [['Referred', 'System', 0]] }); // open 25 h
    await seed({ at: new Date(now - 2 * 3600_000), trail: [['Referred', 'System', 0]] }); // open 2 h: not past target
    try {
      const referral = (await get('/reports/turnaround')).stages[0];
      expect(referral.sla).toEqual({ targetSeconds: 86400, withinTarget: 2, ended: 3, openPastTarget: 1 });
    } finally {
      clock.mockRestore();
    }
  });

  // ---- decision mix ----
  itDb('AC-RPT-06 the decision mix counts outcomes and overridden cases once per application', async () => {
    await seed({ outcome: 'auto_approve' });
    await seed({ outcome: 'decline', codes: [{ code: 'SC_LOW_SCORE', staffText: 'Low score', borrowerText: 'x' }] });
    await seed({ outcome: 'refer', codes: [thin], recommended: true });
    await seed({ outcome: 'refer', codes: [thin] });
    await seed({ at: new Date('2026-05-01T00:00:00Z'), outcome: 'refer', codes: [thin], recommended: true }); // outside
    const body = await get(`/reports/decision-mix${MAR}`);
    expect(body.outcomes).toEqual({ autoApproved: 1, declined: 1, referred: 2 });
    expect(body.overridden).toBe(1);
  });

  itDb('AC-RPT-07 reason codes are counted by code for declines and referrals only', async () => {
    const low = { code: 'SC_LOW_SCORE', staffText: 'Low score', borrowerText: 'x' };
    await seed({ outcome: 'decline', codes: [low] });
    await seed({ outcome: 'refer', codes: [thin] });
    await seed({ outcome: 'refer', codes: [thin, low] });
    await seed({ outcome: 'auto_approve', codes: [low] }); // not a decline or referral
    const { reasonCodes } = await get('/reports/decision-mix');
    expect(reasonCodes).toEqual([
      { code: 'RF_THIN_FILE', staffText: 'Thin credit file', count: 2 },
      { code: 'SC_LOW_SCORE', staffText: 'Low score', count: 2 },
    ]);
  });

  itDb('AC-RPT-08 a sanctions-escalated case counts as a restricted decline; KO_SANCTIONS and the word sanctions appear nowhere', async () => {
    await seed({ outcome: 'decline', escalated: true, codes: [{ code: 'KO_SANCTIONS', staffText: 'Sanctions screening hit', borrowerText: 'x' }], trail: [['Declined', 'System', 1]] });
    const mix = await get('/reports/decision-mix');
    expect(mix.outcomes.declined).toBe(1);
    expect(mix.reasonCodes).toEqual([expect.objectContaining({ code: 'DECLINED_RESTRICTED', count: 1 })]);
    const all = JSON.stringify([mix, await get('/reports/funnel'), await get('/reports/turnaround')]);
    expect(all).not.toMatch(/KO_SANCTIONS/);
    expect(all).not.toMatch(/sanction/i);
  });

  itDb('AC-CMP-05 RF_RELATED_PARTY is counted like any other reason code', async () => {
    const rp = { code: 'RF_RELATED_PARTY', staffText: 'Related party', borrowerText: 'Needs review' };
    await seed({ outcome: 'refer', codes: [rp] });
    await seed({ outcome: 'refer', codes: [rp, thin] });
    const { reasonCodes } = await get('/reports/decision-mix');
    expect(reasonCodes).toEqual(expect.arrayContaining([{ code: 'RF_RELATED_PARTY', staffText: 'Related party', count: 2 }, { code: 'RF_THIN_FILE', staffText: 'Thin credit file', count: 1 }]));
  });

  // ---- access ----
  for (const route of ROUTES) {
    itDb(`AC-RPT-09 ${route}: only the supervisor reads; other roles get 403, no token 401`, async () => {
      for (const user of ALL_USERS) {
        const res = await call(ctx, 'get', route, ctx.tokens[user]);
        expect([user, res.status]).toEqual([user, user === 'ella' ? 200 : 403]);
      }
      const none = await call(ctx, 'get', route);
      expect(none.status).toBe(401);
      expect(none.headers['content-type']).toMatch(PROBLEM);
    });
  }

  itDb('AC-RPT-10 the report routes accept GET only; POST, PUT, PATCH and DELETE are refused and nothing changes', async () => {
    await seed({ outcome: 'refer', codes: [thin], trail: [['Referred', 'System', 1]] });
    const count = async () => (await ctx.ds.query(`SELECT (SELECT count(*) FROM applications)::int a, (SELECT count(*) FROM case_history)::int h, (SELECT count(*) FROM decision_records)::int d`))[0];
    const before = await count();
    const funnelBefore = await get('/reports/funnel');
    for (const route of ROUTES) {
      for (const method of ['post', 'put', 'patch', 'delete'] as const) {
        const res = await call(ctx, method, route, ctx.tokens.ella, {});
        expect([method, route, res.status >= 400 && res.status < 500]).toEqual([method, route, true]);
      }
    }
    expect(await count()).toEqual(before);
    expect(await get('/reports/funnel')).toEqual(funnelBefore);
  });
});
