import type { ApplicationDto, DecisionDto } from '@whitebank/core';
import { Ctx, OK, approveCase, boot, call, created, itDb, personaApplicant, recBody, recommend, shutdown, statusOf } from '../f2/f2-support';

describe('S10a acceptance: related-party referral through the existing flow', () => {
  let ctx: Ctx;
  beforeAll(async () => {
    if (process.env.DATABASE_URL) ctx = await boot();
  });
  afterAll(() => shutdown(ctx));

  const relatedReferred = async () => created(ctx, await personaApplicant(ctx, 'relatedParty'), { amount: '100000.00', tenorMonths: 24 });
  const idsFor = async (user: 'paolo' | 'rina' | 'marco') =>
    ((await call(ctx, 'get', '/applications', ctx.tokens[user])).body as ApplicationDto[]).map((a) => a.id);

  itDb('AC-CMP-04 the related-party case is Referred and visible to the loan officer only, not the approver or loan ops', async () => {
    const app = await relatedReferred();
    expect(app.status).toBe('Referred');
    expect(app.referral?.primaryTrigger).toBe('RF_RELATED_PARTY');
    expect(await idsFor('paolo')).toContain(app.id);
    expect(await idsFor('rina')).not.toContain(app.id);
    expect(await idsFor('marco')).not.toContain(app.id);
  });

  itDb('AC-CMP-04 the decision record stores the flag and the trigger, and replay matches it', async () => {
    const app = await relatedReferred();
    const d = (await call(ctx, 'get', `/applications/${app.id}/decision`, ctx.tokens.paolo)).body as DecisionDto;
    expect(d).toMatchObject({ outcome: 'refer', score: 742, band: 'refer' });
    expect(d.reasonCodes.map((r) => r.code)).toEqual(['RF_RELATED_PARTY']);
    const [row] = await ctx.ds.query('SELECT inputs FROM decision_records WHERE application_id = $1', [app.id]);
    expect(row.inputs.kyc).toEqual({ sanctionsHit: false, relatedParty: true });
    const replay = await call(ctx, 'post', `/applications/${app.id}/decision/replay`, ctx.tokens.paolo);
    expect(OK).toContain(replay.status);
    expect(replay.body).toMatchObject({ outcome: 'refer', score: 742, matchesStored: true });
  });

  itDb('AC-CMP-04 the case is recommended and approved like any referral, with no new step', async () => {
    const app = await relatedReferred();
    expect(OK).toContain((await recommend(ctx, app.id, recBody())).status);
    expect(await statusOf(ctx, app.id)).toBe('Recommended');
    expect(OK).toContain((await approveCase(ctx, app.id)).status);
    expect(await statusOf(ctx, app.id)).toBe('Approved');
  });
});
