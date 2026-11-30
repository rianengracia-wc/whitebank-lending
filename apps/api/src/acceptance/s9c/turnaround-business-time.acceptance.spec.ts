/**
 * S9c acceptance: the turnaround report counts business time (LND-PLT-005, LND-RPT-002). Covers AC-HOL-14 and AC-HOL-15.
 * Case history is seeded with explicit Manila instants and the report clock is fixed, so nothing depends on the real date.
 */
import { randomUUID } from 'node:crypto';
import { SEED_IDS, TENANT_ID, systemClock, testing } from '@whitebank/base';
import { S3Ctx, boot3, call, itDb, newApplicant, shutdown } from '../s3/s3-support';

const manila = (local: string) => new Date(`${local}+08:00`);
const RINA = 'Rina Aquino';
const ELLA = 'Ella Reyes';
const HOUR = 3600;

describe('S9c acceptance: turnaround in business time', () => {
  let ctx: S3Ctx;
  beforeAll(async () => {
    if (process.env.DATABASE_URL) ctx = await boot3();
  });
  beforeEach(async () => {
    if (ctx) await testing.resetAndSeed(ctx.ds);
  });
  afterEach(() => jest.restoreAllMocks());
  afterAll(() => shutdown(ctx));

  /** One application with its Submitted entry and a trail of [status, actor, instant]. */
  async function seed(submitted: Date, trail: [string, string, Date][]): Promise<void> {
    const id = randomUUID();
    const applicant = await newApplicant(ctx);
    await ctx.ds.query(
      `INSERT INTO applications (id, tenant_id, applicant_id, product_id, ruleset_version_id, amount, tenor_months, status, created_by)
       VALUES ($1,$2,$3,$4,$5,'100000.00',12,'Submitted',$6)`,
      [id, TENANT_ID, applicant, SEED_IDS.product, SEED_IDS.ruleSetV1, SEED_IDS.paolo],
    );
    const hist = (to: string, actor: string, ts: Date) =>
      ctx.ds.query(`INSERT INTO case_history (tenant_id, application_id, actor_type, actor_name, action, to_status, created_at) VALUES ($1,$2,'user',$3,'fixture',$4,$5)`, [TENANT_ID, id, actor, to, ts]);
    await hist('Submitted', RINA, submitted);
    for (const [to, actor, ts] of trail) await hist(to, actor, ts);
  }
  const at = (now: string) => jest.spyOn(systemClock, 'now').mockReturnValue(manila(now));
  const turnaround = async () => (await call(ctx, 'get', '/reports/turnaround', ctx.tokens.ella)).body;

  itDb('AC-HOL-14 a weekend is not turnaround: Friday 17:00 to Monday 09:00 is 57 600 s, overall and under the user', async () => {
    at('2026-11-30T12:00:00');
    const start = manila('2026-11-20T17:00:00');
    await seed(start, [['Referred', 'System', start], ['Recommended', RINA, manila('2026-11-23T09:00:00')]]);
    const body = await turnaround();
    expect(body).toMatchObject({ businessDaysOnly: true, calendarVersion: 1 });
    const referral = body.stages[0];
    expect(referral).toMatchObject({ stage: 'referral', count: 1, medianSeconds: 57_600, maxSeconds: 57_600 });
    expect(referral.byUser).toEqual([{ userName: RINA, count: 1, medianSeconds: 57_600, maxSeconds: 57_600 }]);
  });

  itDb('AC-HOL-14 the Monday holiday is skipped too: Friday 2026-11-27 17:00 to Tuesday 2026-12-01 09:00 is 57 600 s', async () => {
    at('2026-12-02T12:00:00');
    const start = manila('2026-11-27T17:00:00');
    await seed(start, [['Referred', 'System', start], ['Recommended', RINA, manila('2026-12-01T09:00:00')]]);
    expect((await turnaround()).stages[0]).toMatchObject({ count: 1, medianSeconds: 57_600, maxSeconds: 57_600 });
  });

  itDb('AC-HOL-14 the other stages are in business time too', async () => {
    at('2026-11-30T12:00:00');
    const rec = manila('2026-11-20T17:00:00');
    await seed(rec, [['Recommended', RINA, rec], ['Approved', ELLA, manila('2026-11-23T09:00:00')]]);
    const accepted = manila('2026-11-20T18:00:00');
    await seed(accepted, [['Offer accepted', RINA, accepted], ['Booked', 'System', manila('2026-11-23T10:00:00')]]);
    const [, decision, booking] = (await turnaround()).stages;
    expect(decision).toMatchObject({ stage: 'decision', count: 1, medianSeconds: 57_600 });
    expect(booking).toMatchObject({ stage: 'booking', count: 1, medianSeconds: 16 * HOUR });
  });

  itDb('AC-HOL-15 the SLA counts business time: 23 business hours across a weekend is within, 24 h + 1 s is not', async () => {
    at('2026-11-30T12:00:00');
    const a = manila('2026-11-20T10:00:00');
    await seed(a, [['Referred', 'System', a], ['Recommended', RINA, manila('2026-11-23T09:00:00')]]); // 23 business hours, 71 clock hours
    const b = manila('2026-11-17T09:00:00');
    await seed(b, [['Referred', 'System', b], ['Recommended', RINA, new Date(b.getTime() + 86_401_000)]]); // 24 h + 1 s on business days
    const c = manila('2026-11-17T09:00:00');
    await seed(c, [['Referred', 'System', c], ['Recommended', RINA, new Date(c.getTime() + 86_400_000)]]); // exactly 24 h
    expect((await turnaround()).stages[0].sla).toEqual({ targetSeconds: 86_400, ended: 3, withinTarget: 2, openPastTarget: 0 });
  });

  itDb('AC-HOL-15 open referrals use business time up to now', async () => {
    const friday = manila('2026-11-20T17:00:00');
    await seed(friday, [['Referred', 'System', friday]]);
    at('2026-11-23T09:00:00'); // Monday morning: 16 business hours
    expect((await turnaround()).stages[0].sla).toMatchObject({ ended: 0, openPastTarget: 0 });
    at('2026-11-24T10:00:00'); // Tuesday 10:00: 16 + 24 + 10 = 50 business hours
    expect((await turnaround()).stages[0].sla).toMatchObject({ openPastTarget: 1 });
  });
});
