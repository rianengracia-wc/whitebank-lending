import { ApplicationEntity, DecisionService, RuleSetVersionEntity, SEED_IDS, testing } from '@whitebank/base';
import type { ApplicationDto, DecisionDto, HistoryEntryDto, QueueRowDto } from '@whitebank/core';
import { boot, call, created, itDb, newApplicant, shutdown, type Ctx } from '../acceptance/support';

const JOEL = { amount: '200000.00', tenorMonths: 36 };
const status = (ctx: Ctx, id: string) => ctx.ds.query(`SELECT status FROM applications WHERE id = $1`, [id]).then((r) => r[0].status);

describe('referral routing, role visibility and queues over HTTP', () => {
  let ctx: Ctx;
  let joel: ApplicationDto;

  beforeAll(async () => {
    if (!process.env.DATABASE_URL) return;
    ctx = await boot();
    joel = await created(ctx, SEED_IDS.joelApplicant, JOEL);
  });
  afterAll(() => shutdown(ctx));

  itDb('AC-F2-01 AC-F2-03 Joel is referred with score 612, grade C and RF_THIN_FILE as the primary trigger', async () => {
    expect(joel.status).toBe('Referred');
    expect(joel.ruleSetVersion).toBe('v2');
    expect(joel.referral?.primaryTrigger).toBe('RF_THIN_FILE');
    expect(joel.referral?.triggers.map((t) => t.code)).toEqual(['RF_THIN_FILE', 'RF_AMOUNT_ABOVE_LIMIT', 'RF_GREY_ZONE']);
    expect(joel.referral?.referredAt).toEqual(expect.any(String));
    expect(joel.offer).toBeNull();
    const d = (await call(ctx, 'get', `/applications/${joel.id}/decision`, ctx.tokens.paolo)).body as DecisionDto;
    expect([d.score, d.grade, d.outcome]).toEqual([612, 'C', 'refer']);
  });

  itDb('AC-F2-05 Maria stays on v1 and replays unchanged, Joel replays under v2 with the stored referral record', async () => {
    // A real decision under v1: the application is pinned to v1 and decided through the service (the API pins the newest set).
    const maria = await testing.createApplicationInStatus(ctx.ds, { status: 'Submitted', applicantId: await newApplicant(ctx) });
    await ctx.ds.transaction(async (tx) => {
      const a = await tx.findOneByOrFail(ApplicationEntity, { id: maria });
      const rs = await tx.findOneByOrFail(RuleSetVersionEntity, { id: SEED_IDS.ruleSetV1 });
      await ctx.app.get(DecisionService).decide(tx, a, rs);
    });
    const m = await call(ctx, 'post', `/applications/${maria}/decision/replay`, ctx.tokens.paolo);
    expect(m.body).toMatchObject({ ruleSetVersion: 'v1', score: 742, matchesStored: true });
    const rm = await created(ctx, await newApplicant(ctx));
    expect(rm.ruleSetVersion).toBe('v2');
    expect(rm.status).toBe('Auto-approved');
    expect(rm.offer).toMatchObject({ amount: '150000.00', tenorMonths: 24 });
    const j = await call(ctx, 'post', `/applications/${joel.id}/decision/replay`, ctx.tokens.paolo);
    expect(j.body.matchesStored).toBe(true);
    expect(j.body.reasonCodes[0].code).toBe('RF_THIN_FILE');
  });

  itDb('AC-F2-06 the decision carries applicant and bureau data for Joel and for a v1 decision', async () => {
    const d = (await call(ctx, 'get', `/applications/${joel.id}/decision`, ctx.tokens.paolo)).body as DecisionDto;
    expect(d.inputs).toMatchObject({
      applicantName: 'Joel Reyes',
      monthlyIncome: '60000.00',
      employmentYears: 3,
      bureau: { file: 'thin', monthlyObligations: '15000.00', creditHistoryYears: 1, existingDefault: false },
      kycCleared: true,
    });
    expect(d.inputs.age).toBeGreaterThan(20);
    expect(JSON.stringify(d.inputs)).not.toMatch(/sanction/i);
    // A v1 decision (pinned to rule set v1) answers with the same shape, from its stored snapshot.
    const maria = await testing.createApplicationInStatus(ctx.ds, { status: 'Auto-approved', applicantId: await newApplicantFor(ctx) });
    const md = (await call(ctx, 'get', `/applications/${maria}/decision`, ctx.tokens.paolo)).body as DecisionDto;
    expect(md.ruleSetVersion).toBe('v1');
    expect(md.inputs).toMatchObject({ applicantName: 'Test Applicant', monthlyIncome: '90000.00', employmentYears: 5, kycCleared: true });
    expect(md.inputs.age).toBeGreaterThan(20);
  });

  itDb('AC-F2-07 the approver and loan ops are refused the Referred case on every read', async () => {
    for (const who of ['rina', 'marco', 'ella'] as const) {
      for (const path of ['', '/history', '/decision']) {
        const res = await call(ctx, 'get', `/applications/${joel.id}${path}`, ctx.tokens[who]);
        expect(res.status).toBe(403);
      }
    }
    const list = (await call(ctx, 'get', '/applications', ctx.tokens.rina)).body as ApplicationDto[];
    expect(list.map((a) => a.id)).not.toContain(joel.id);
  });

  itDb('AC-F2-07 the approver sees only a Recommended case; loan ops is refused every approval-stage status', async () => {
    const rec = await testing.createApplicationInStatus(ctx.ds, { status: 'Recommended', applicantId: await newApplicantFor(ctx), ruleSetId: SEED_IDS.ruleSetV2 });
    const auto = await testing.createApplicationInStatus(ctx.ds, { status: 'Auto-approved', applicantId: await newApplicantFor(ctx) });
    for (const path of ['', '/history', '/decision']) {
      expect((await call(ctx, 'get', `/applications/${rec}${path}`, ctx.tokens.rina)).status).toBe(200);
      expect((await call(ctx, 'get', `/applications/${auto}${path}`, ctx.tokens.rina)).status).toBe(403);
    }
    const one = (await call(ctx, 'get', `/applications/${rec}`, ctx.tokens.rina)).body as ApplicationDto;
    expect(one.authorityLimit).toBe('1000000.00');
    expect(one.recommendation?.authorName).toBe('Paolo Tan');
    expect((await call(ctx, 'get', `/applications/${rec}`, ctx.tokens.paolo)).body.authorityLimit).toBeNull();
    const ids = ((await call(ctx, 'get', '/applications', ctx.tokens.rina)).body as ApplicationDto[]).map((a) => a.id);
    expect(ids).toContain(rec);
    expect(ids).not.toContain(auto);
    for (const s of ['Referred', 'Recommended', 'Approved', 'Escalated'] as const) {
      const id = await testing.createApplicationInStatus(ctx.ds, { status: s, applicantId: await newApplicantFor(ctx) });
      for (const who of ['marco', 'ella'] as const) expect((await call(ctx, 'get', `/applications/${id}`, ctx.tokens[who])).status).toBe(403);
    }
  });

  itDb('AC-F2-04 Joel is in the officer queue with RF_THIN_FILE, PHP 200000.00 and 36 months, and in no other list', async () => {
    const q = (await call(ctx, 'get', '/queues/referral', ctx.tokens.paolo)).body as QueueRowDto[];
    const row = q.find((r) => r.applicationId === joel.id);
    expect(row).toMatchObject({ primaryTrigger: 'RF_THIN_FILE', amount: '200000.00', tenorMonths: 36, status: 'Referred', applicantName: 'Joel Reyes' });
    expect(row?.referredAt).toEqual(expect.any(String));
    const times = q.map((r) => r.referredAt ?? '');
    expect(times).toEqual([...times].sort());
    expect((await call(ctx, 'get', '/queues/referral', ctx.tokens.rina)).status).toBe(403);
    expect((await call(ctx, 'get', '/queues/referral', ctx.tokens.marco)).status).toBe(403);
    const approvals = (await call(ctx, 'get', '/queues/approval', ctx.tokens.rina)).body as QueueRowDto[];
    expect(approvals.map((r) => r.applicationId)).not.toContain(joel.id);
    expect((await call(ctx, 'get', '/queues/approval', ctx.tokens.paolo)).status).toBe(403);
  });

  itDb('AC-F2-24 the approval queue marks the override with reason code, recommender and headroom', async () => {
    const id = await testing.createApplicationInStatus(ctx.ds, { status: 'Recommended', applicantId: await newApplicantFor(ctx), ruleSetId: SEED_IDS.ruleSetV2 });
    const q = (await call(ctx, 'get', '/queues/approval', ctx.tokens.rina)).body as QueueRowDto[];
    const row = q.find((r) => r.applicationId === id);
    expect(row).toMatchObject({
      override: true,
      headroom: '880000.00',
      status: 'Recommended',
      recommendation: { decision: 'counter_offer', amount: '120000.00', tenorMonths: 36, reasonCode: 'OV_MITIGATING_FACTORS', authorName: 'Paolo Tan' },
    });
    expect(await status(ctx, id)).toBe('Recommended');
  });

  itDb('AC-F2-01 the history of the referral names the case and stays readable by the officer', async () => {
    const h = (await call(ctx, 'get', `/applications/${joel.id}/history`, ctx.tokens.paolo)).body as HistoryEntryDto[];
    expect(h.map((e) => e.toStatus)).toEqual(['Submitted', 'Referred']);
  });
});

const newApplicantFor = (ctx: Ctx) => newApplicant(ctx);
