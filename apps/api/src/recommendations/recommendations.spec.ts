import { SEED_IDS, testing } from '@whitebank/base';
import { PROBLEM, boot, call, countRows, created, itDb, newApplicant, shutdown, statusOf, type Ctx } from '../acceptance/support';

const COUNTER = { decision: 'counter_offer', amount: '120000.00', tenorMonths: 36, reasonCode: 'OV_MITIGATING_FACTORS', rationale: 'Stable employment and a clean repayment record.' };

describe('recommendations over HTTP (task 4.1)', () => {
  let ctx: Ctx;
  beforeAll(async () => {
    if (!process.env.DATABASE_URL) return;
    ctx = await boot();
  });
  afterAll(() => shutdown(ctx));

  const referred = async () => (await testing.createApplicationInStatus(ctx.ds, { status: 'Referred', applicantId: await newApplicant(ctx), ruleSetId: SEED_IDS.ruleSetV2 }));
  const rec = (id: string, body: unknown, who: 'paolo' | 'rina' | 'marco' | 'ella' = 'paolo') => call(ctx, 'post', `/applications/${id}/recommendation`, ctx.tokens[who], body);

  itDb('AC-F2-08 a recommendation moves a Referred case to Recommended and references the unchanged decision record', async () => {
    const joel = await created(ctx, SEED_IDS.joelApplicant, { amount: '200000.00', tenorMonths: 36 });
    expect(joel.status).toBe('Referred');
    const [before] = await ctx.ds.query(`SELECT * FROM decision_records WHERE application_id = $1`, [joel.id]);
    const res = await rec(joel.id, COUNTER);
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ decision: 'counter_offer', amount: '120000.00', tenorMonths: 36, reasonCode: 'OV_MITIGATING_FACTORS', decisionRecordId: before.id, authorName: 'Paolo Tan' });
    expect(await statusOf(ctx, joel.id)).toBe('Recommended');
    const [after] = await ctx.ds.query(`SELECT * FROM decision_records WHERE application_id = $1`, [joel.id]);
    expect(after).toEqual(before);
    const [row] = await ctx.ds.query(`SELECT decision_record_id FROM recommendations WHERE application_id = $1`, [joel.id]);
    expect(row.decision_record_id).toBe(before.id);
    const h = await call(ctx, 'get', `/applications/${joel.id}/history`, ctx.tokens.paolo);
    const last = h.body[h.body.length - 1];
    expect(last).toMatchObject({ action: 'recommend', fromStatus: 'Referred', toStatus: 'Recommended', actorName: 'Paolo Tan' });
    expect(last.note).toMatchObject({ decision: 'counter_offer', amount: '120000.00', tenorMonths: 36, reasonCode: 'OV_MITIGATING_FACTORS', rationale: COUNTER.rationale });
  });

  itDb('AC-F2-08 a second recommendation, or one on a case that is not Referred, is 409 and changes nothing', async () => {
    const id = await referred();
    expect((await rec(id, COUNTER)).status).toBe(201);
    expect((await rec(id, COUNTER)).status).toBe(409);
    expect(await countRows(ctx, 'recommendations', id)).toBe(1);
    for (const status of ['Auto-approved', 'Declined', 'Offer accepted'] as const) {
      const other = await testing.createApplicationInStatus(ctx.ds, { status, applicantId: await newApplicant(ctx) });
      expect((await rec(other, COUNTER)).status).toBe(409);
      expect(await countRows(ctx, 'recommendations', other)).toBe(0);
    }
  });

  itDb('AC-F2-08 approve and decline recommendations carry no terms', async () => {
    const a = await referred();
    const res = await rec(a, { decision: 'approve', reasonCode: 'OV_RELATIONSHIP', rationale: 'Long relationship with the bank.' });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ decision: 'approve', amount: null, tenorMonths: null });
    const d = await rec(await referred(), { decision: 'decline', reasonCode: 'OV_OTHER', rationale: 'The thin file is too risky.' });
    expect(d.body).toMatchObject({ decision: 'decline', amount: null });
  });

  itDb('AC-F2-09 a counter-offer of 120000.00 over 36 months is accepted', async () => {
    expect((await rec(await referred(), COUNTER)).status).toBe(201);
  });

  const bad: [string, Record<string, unknown>, string][] = [
    ['10000.00', { amount: '10000.00' }, 'amount'],
    ['600000.00', { amount: '600000.00' }, 'amount'],
    ['3 months', { tenorMonths: 3 }, 'tenorMonths'],
    ['72 months', { tenorMonths: 72 }, 'tenorMonths'],
    ['a JSON number', { amount: 120000 }, 'amount'],
  ];
  for (const [label, change, field] of bad) {
    itDb(`AC-F2-09 a counter-offer with ${label} is 422 naming ${field} and nothing is stored`, async () => {
      const id = await referred();
      const res = await rec(id, { ...COUNTER, ...change });
      expect(res.status).toBe(422);
      expect(res.headers['content-type']).toMatch(PROBLEM);
      expect(res.body.errors.map((e: { field: string }) => e.field)).toContain(field);
      expect(await statusOf(ctx, id)).toBe('Referred');
      expect(await countRows(ctx, 'recommendations', id)).toBe(0);
    });
  }

  itDb('AC-F2-10 a missing, unknown or short reason or rationale is 422 naming the field', async () => {
    const id = await referred();
    const cases: [Record<string, unknown>, string][] = [
      [{ reasonCode: undefined }, 'reasonCode'],
      [{ reasonCode: 'OV_NOPE' }, 'reasonCode'],
      [{ rationale: undefined }, 'rationale'],
      [{ rationale: 'too short' }, 'rationale'],
    ];
    for (const [change, field] of cases) {
      const res = await rec(id, { ...COUNTER, ...change });
      expect(res.status).toBe(422);
      expect(res.body.errors.map((e: { field: string }) => e.field)).toContain(field);
    }
    expect(await countRows(ctx, 'recommendations', id)).toBe(0);
  });

  itDb('AC-F2-10 the reason code and rationale are stored with the recommendation and the list is served', async () => {
    const id = await referred();
    await rec(id, COUNTER);
    const [row] = await ctx.ds.query(`SELECT reason_code, rationale FROM recommendations WHERE application_id = $1`, [id]);
    expect(row).toEqual({ reason_code: 'OV_MITIGATING_FACTORS', rationale: COUNTER.rationale });
    const list = await call(ctx, 'get', '/override-reasons', ctx.tokens.paolo);
    expect(list.body.map((r: { code: string }) => r.code)).toEqual(['OV_DATA_CORRECTION', 'OV_MITIGATING_FACTORS', 'OV_OTHER', 'OV_POLICY_EXCEPTION', 'OV_RELATIONSHIP']);
    const read = await call(ctx, 'get', `/applications/${id}/recommendation`, ctx.tokens.rina);
    expect(read.body).toMatchObject({ reasonCode: 'OV_MITIGATING_FACTORS' });
    const none = await call(ctx, 'get', `/applications/${await referred()}/recommendation`, ctx.tokens.paolo);
    expect(none.status).toBe(200);
    expect(none.body === null || Object.keys(none.body).length === 0).toBe(true);
  });

  itDb('AC-F2-11 the approver, loan ops and the supervisor cannot recommend and nothing is stored', async () => {
    const id = await referred();
    for (const who of ['rina', 'marco', 'ella'] as const) expect((await rec(id, COUNTER, who)).status).toBe(403);
    expect(await countRows(ctx, 'recommendations', id)).toBe(0);
    expect(await statusOf(ctx, id)).toBe('Referred');
    expect((await call(ctx, 'get', '/override-reasons', ctx.tokens.rina)).status).toBe(200); // the approver needs the reasons to decline
    expect((await call(ctx, 'get', '/override-reasons', ctx.tokens.marco)).status).toBe(403);
  });
});
