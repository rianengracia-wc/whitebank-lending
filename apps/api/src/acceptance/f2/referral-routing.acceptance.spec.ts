import type { ApplicationDto, DecisionDto, HistoryEntryDto } from '@whitebank/core';
import { Ctx, PROBLEM, boot, call, fixture, itDb, joelReferred, shutdown, statusOf } from './f2-support';

describe('F2 acceptance: referral routing and case view', () => {
  let ctx: Ctx;
  beforeAll(async () => {
    if (process.env.DATABASE_URL) ctx = await boot();
  });
  afterAll(() => shutdown(ctx));

  const decisionOf = async (id: string) => (await call(ctx, 'get', `/applications/${id}/decision`, ctx.tokens.paolo)).body as DecisionDto;

  itDb('AC-F2-01 Joel is Referred (not declined) with score 612, grade C and the thin-file primary trigger', async () => {
    const app = await joelReferred(ctx);
    expect(app.status).toBe('Referred');
    expect(app.referral?.primaryTrigger).toBe('RF_THIN_FILE');
    const d = await decisionOf(app.id);
    expect(d).toMatchObject({ outcome: 'refer', score: 612, grade: 'C', band: 'refer' });
    expect(d.reasonCodes[0].code).toBe('RF_THIN_FILE');
    expect(await statusOf(ctx, app.id)).toBe('Referred');
  });

  itDb('AC-F2-01 a referred case cannot be read without a token (401)', async () => {
    const app = await joelReferred(ctx);
    expect((await call(ctx, 'get', `/applications/${app.id}/decision`)).status).toBe(401);
  });

  itDb('AC-F2-03 the referred case lists both triggers with staff text, thin file first', async () => {
    const app = await joelReferred(ctx);
    const d = await decisionOf(app.id);
    expect(d.reasonCodes.map((r) => r.code)).toEqual(expect.arrayContaining(['RF_THIN_FILE', 'RF_AMOUNT_ABOVE_LIMIT']));
    expect(d.reasonCodes[0].code).toBe('RF_THIN_FILE');
    for (const r of d.reasonCodes) {
      expect(r.staffText.length).toBeGreaterThan(0);
      expect(r.borrowerText.length).toBeGreaterThan(0);
    }
    expect(app.referral?.triggers.map((t) => t.code)).toEqual(expect.arrayContaining(['RF_THIN_FILE', 'RF_AMOUNT_ABOVE_LIMIT']));
    expect(app.referral?.referredAt).toEqual(expect.any(String));
  });

  itDb('AC-F2-03 a case that was not referred carries no referral', async () => {
    const app = (await call(ctx, 'get', `/applications/${await fixture(ctx, 'Auto-approved')}`, ctx.tokens.paolo)).body as ApplicationDto;
    expect(app.referral).toBeNull();
  });

  itDb('AC-F2-06 the case view data: applicant, rule results, score, reason codes, trigger and bureau summary', async () => {
    const app = await joelReferred(ctx);
    const read = (await call(ctx, 'get', `/applications/${app.id}`, ctx.tokens.paolo)).body as ApplicationDto;
    expect(read).toMatchObject({ applicantName: 'Joel Reyes', amount: '200000.00', tenorMonths: 36, status: 'Referred' });
    expect(read.referral?.primaryTrigger).toBe('RF_THIN_FILE');
    const d = await decisionOf(app.id);
    expect(d.ruleResults.map((r) => r.rule).sort()).toEqual(['age', 'debt_to_income', 'existing_default', 'sanctions']);
    for (const r of d.ruleResults) expect(typeof r.passed).toBe('boolean');
    expect(d.score).toBe(612);
    expect(d.grade).toBe('C');
    expect(d.reasonCodes.length).toBeGreaterThan(0);
    // The bureau summary reaches the view through the scoring factors: the file is thin.
    expect(JSON.stringify(d.factorPoints).toLowerCase()).toContain('thin');
    const history = (await call(ctx, 'get', `/applications/${app.id}/history`, ctx.tokens.paolo)).body as HistoryEntryDto[];
    expect(history.at(-1)).toMatchObject({ toStatus: 'Referred' });
  });

  itDb('AC-F2-06 an unknown application is 404 problem+json', async () => {
    const res = await call(ctx, 'get', '/applications/00000000-0000-4000-8000-000000000000', ctx.tokens.paolo);
    expect(res.status).toBe(404);
    expect(res.headers['content-type']).toMatch(PROBLEM);
  });

  itDb('AC-F2-07 the approver cannot open a Referred or Auto-approved case, nor its decision or history (403)', async () => {
    for (const status of ['Referred', 'Auto-approved'] as const) {
      const id = await fixture(ctx, status);
      for (const path of [`/applications/${id}`, `/applications/${id}/decision`, `/applications/${id}/history`]) {
        const res = await call(ctx, 'get', path, ctx.tokens.rina);
        expect(res.status).toBe(403);
        expect(res.headers['content-type']).toMatch(PROBLEM);
      }
    }
  });

  itDb('AC-F2-07 the approver can open a Recommended case, and lists only cases with a recommendation', async () => {
    const referred = await fixture(ctx, 'Referred');
    const rec = await fixture(ctx, 'Recommended');
    expect((await call(ctx, 'get', `/applications/${rec}`, ctx.tokens.rina)).status).toBe(200);
    const ids = ((await call(ctx, 'get', '/applications', ctx.tokens.rina)).body as ApplicationDto[]).map((a) => a.id);
    expect(ids).toContain(rec);
    expect(ids).not.toContain(referred);
  });

  itDb('AC-F2-07 loan ops and the supervisor cannot open a Referred, Recommended, Approved or Escalated case (403); anonymous 401', async () => {
    for (const status of ['Referred', 'Recommended', 'Approved', 'Escalated'] as const) {
      const id = await fixture(ctx, status);
      for (const u of ['marco', 'ella'] as const) {
        expect((await call(ctx, 'get', `/applications/${id}`, ctx.tokens[u])).status).toBe(403);
        expect((await call(ctx, 'get', `/applications/${id}/decision`, ctx.tokens[u])).status).toBe(403);
      }
    }
    expect((await call(ctx, 'get', `/applications/${await fixture(ctx, 'Referred')}`)).status).toBe(401);
  });
});
