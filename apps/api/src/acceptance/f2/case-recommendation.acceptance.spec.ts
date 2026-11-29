import { randomUUID } from 'node:crypto';
import type { DecisionDto, OverrideReasonDto, RecommendationDto } from '@whitebank/core';
import { Ctx, PROBLEM, RATIONALE, boot, call, countRows, fixture, historyCount, itDb, joelReferred, recBody, recommend, shutdown, statusOf } from './f2-support';

describe('F2 acceptance: recommendation and override', () => {
  let ctx: Ctx;
  beforeAll(async () => {
    if (process.env.DATABASE_URL) ctx = await boot();
  });
  afterAll(() => shutdown(ctx));

  const nRecs = (id: string) => countRows(ctx, 'recommendations', id);
  const readRec = async (id: string) => (await call(ctx, 'get', `/applications/${id}/recommendation`, ctx.tokens.paolo)).body as RecommendationDto;

  itDb('AC-F2-08 the officer recommends a counter-offer; the case is Recommended, the recommendation names Paolo', async () => {
    const app = await joelReferred(ctx);
    const before = await historyCount(ctx, app.id);
    expect([200, 201]).toContain((await recommend(ctx, app.id, recBody())).status);
    expect(await statusOf(ctx, app.id)).toBe('Recommended');
    const rec = await readRec(app.id);
    expect(rec).toMatchObject({ decision: 'counter_offer', amount: '120000.00', tenorMonths: 36, authorName: 'Paolo Tan', applicationId: app.id });
    expect(Date.parse(rec.createdAt)).not.toBeNaN();
    expect(await historyCount(ctx, app.id)).toBe(before + 1);
  });

  itDb('AC-F2-08 approve and decline recommendations are accepted without terms', async () => {
    for (const decision of ['approve', 'decline']) {
      const app = await joelReferred(ctx);
      expect([200, 201]).toContain((await recommend(ctx, app.id, { decision, reasonCode: 'OV_RELATIONSHIP', rationale: RATIONALE })).status);
      expect(await readRec(app.id)).toMatchObject({ decision, amount: null, tenorMonths: null });
      expect(await statusOf(ctx, app.id)).toBe('Recommended');
    }
  });

  itDb('AC-F2-08 the recommendation references the decision record and leaves it unchanged', async () => {
    const app = await joelReferred(ctx);
    const d = (await call(ctx, 'get', `/applications/${app.id}/decision`, ctx.tokens.paolo)).body as DecisionDto;
    const before = (await ctx.ds.query(`SELECT * FROM decision_records WHERE application_id = $1`, [app.id]))[0];
    await recommend(ctx, app.id, recBody());
    expect((await readRec(app.id)).decisionRecordId).toBe(d.id);
    expect((await ctx.ds.query(`SELECT * FROM decision_records WHERE application_id = $1`, [app.id]))[0]).toEqual(before);
  });

  itDb('AC-F2-08 only a Referred case can be recommended: Auto-approved, Recommended, Approved, Declined answer 409; unknown 404', async () => {
    for (const status of ['Auto-approved', 'Recommended', 'Approved', 'Declined'] as const) {
      const id = await fixture(ctx, status);
      const before = await nRecs(id);
      const res = await recommend(ctx, id, recBody());
      expect(res.status).toBe(409);
      expect(res.headers['content-type']).toMatch(PROBLEM);
      expect(await statusOf(ctx, id)).toBe(status);
      expect(await nRecs(id)).toBe(before);
    }
    expect((await recommend(ctx, randomUUID(), recBody())).status).toBe(404);
  });

  itDb('AC-F2-09 PHP 120,000.00 over 36 months is stored with exactly those terms; the product-limit edges are accepted', async () => {
    const app = await joelReferred(ctx);
    expect([200, 201]).toContain((await recommend(ctx, app.id, recBody())).status);
    const rec = await readRec(app.id);
    expect([rec.amount, rec.tenorMonths]).toEqual(['120000.00', 36]);
    for (const [amount, tenorMonths] of [['20000.00', 6], ['500000.00', 60]] as const) {
      const a = await joelReferred(ctx);
      expect([200, 201]).toContain((await recommend(ctx, a.id, recBody({ amount, tenorMonths }))).status);
    }
  });

  itDb('AC-F2-09 out-of-limit amount or tenor, and a JSON-number amount, are 422 naming the field and store nothing', async () => {
    const app = await joelReferred(ctx);
    const cases: [Record<string, unknown>, string][] = [
      [{ amount: '19999.99' }, 'amount'],
      [{ amount: '10000.00' }, 'amount'],
      [{ amount: '500000.01' }, 'amount'],
      [{ amount: '600000.00' }, 'amount'],
      [{ amount: 120000 }, 'amount'],
      [{ tenorMonths: 5 }, 'tenorMonths'],
      [{ tenorMonths: 3 }, 'tenorMonths'],
      [{ tenorMonths: 61 }, 'tenorMonths'],
      [{ tenorMonths: 72 }, 'tenorMonths'],
    ];
    for (const [over, field] of cases) {
      const res = await recommend(ctx, app.id, recBody(over));
      expect(res.status).toBe(422);
      expect(res.headers['content-type']).toMatch(PROBLEM);
      expect(res.body.errors.map((e: { field: string }) => e.field)).toContain(field);
    }
    expect(await nRecs(app.id)).toBe(0);
    expect(await statusOf(ctx, app.id)).toBe('Referred');
  });

  itDb('AC-F2-09 a counter-offer without terms is 422', async () => {
    const app = await joelReferred(ctx);
    expect((await recommend(ctx, app.id, { decision: 'counter_offer', reasonCode: 'OV_OTHER', rationale: RATIONALE })).status).toBe(422);
    expect(await nRecs(app.id)).toBe(0);
  });

  itDb('AC-F2-10 missing, unknown or short reason code and rationale are 422 naming the field; the case stays Referred', async () => {
    const app = await joelReferred(ctx);
    const cases: [Record<string, unknown>, string][] = [
      [{ reasonCode: undefined }, 'reasonCode'],
      [{ reasonCode: '' }, 'reasonCode'],
      [{ reasonCode: 'OV_NOT_IN_THE_LIST' }, 'reasonCode'],
      [{ rationale: undefined }, 'rationale'],
      [{ rationale: '' }, 'rationale'],
      [{ rationale: 'too short' }, 'rationale'], // 9 characters
    ];
    for (const [over, field] of cases) {
      const res = await recommend(ctx, app.id, recBody(over));
      expect(res.status).toBe(422);
      expect(res.headers['content-type']).toMatch(PROBLEM);
      expect(res.body.errors.map((e: { field: string }) => e.field)).toContain(field);
    }
    expect(await nRecs(app.id)).toBe(0);
    expect(await statusOf(ctx, app.id)).toBe('Referred');
  });

  itDb('AC-F2-10 a rationale of exactly 10 characters is accepted; reason code and rationale are stored and returned', async () => {
    const app = await joelReferred(ctx);
    expect([200, 201]).toContain((await recommend(ctx, app.id, recBody({ rationale: '0123456789' }))).status);
    expect(await readRec(app.id)).toMatchObject({ reasonCode: 'OV_MITIGATING_FACTORS', rationale: '0123456789' });
    expect(await ctx.ds.query(`SELECT reason_code, rationale FROM recommendations WHERE application_id = $1`, [app.id])).toEqual([
      { reason_code: 'OV_MITIGATING_FACTORS', rationale: '0123456789' },
    ]);
  });

  itDb('AC-F2-10 the override reasons are served to the officer and the approver (five seeded codes; the approver needs them to decline), refused to loan ops and the supervisor (403) and anonymous (401)', async () => {
    const res = await call(ctx, 'get', '/override-reasons', ctx.tokens.paolo);
    expect(res.status).toBe(200);
    expect((res.body as OverrideReasonDto[]).map((r) => r.code).sort()).toEqual(
      ['OV_DATA_CORRECTION', 'OV_MITIGATING_FACTORS', 'OV_OTHER', 'OV_POLICY_EXCEPTION', 'OV_RELATIONSHIP'],
    );
    expect((await call(ctx, 'get', '/override-reasons', ctx.tokens.rina)).status).toBe(200);
    for (const u of ['marco', 'ella'] as const) expect((await call(ctx, 'get', '/override-reasons', ctx.tokens[u])).status).toBe(403);
    expect((await call(ctx, 'get', '/override-reasons')).status).toBe(401);
  });

  itDb('AC-F2-11 approver, loan ops and supervisor get 403, anonymous 401; nothing is stored and the case stays Referred', async () => {
    const app = await joelReferred(ctx);
    for (const u of ['rina', 'marco', 'ella'] as const) {
      const res = await recommend(ctx, app.id, recBody(), u);
      expect(res.status).toBe(403);
      expect(res.headers['content-type']).toMatch(PROBLEM);
    }
    expect((await call(ctx, 'post', `/applications/${app.id}/recommendation`, undefined, recBody())).status).toBe(401);
    expect(await nRecs(app.id)).toBe(0);
    expect(await statusOf(ctx, app.id)).toBe('Referred');
  });
});
