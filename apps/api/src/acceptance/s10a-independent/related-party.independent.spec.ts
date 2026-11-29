/**
 * S10a independent acceptance tests for the related-party referral (AC-CMP-01, 02, 03, 04).
 * The persona comes from TEST_PERSONAS.relatedParty (clean KYC/AML result with relatedParty true, score 742, approve band).
 */
import type { ApplicationDto, DecisionDto, HistoryEntryDto, QueueRowDto } from '@whitebank/core';
import { resetSwitches, setSwitch } from '../../test-utils';
import { S3Ctx, approveCase, boot3, call, created, itDb, joelReferred, newApplicant, recBody, recommend, relatedPartyPersona, shutdown } from './s10a-support';

describe('S10a independent: related-party referral', () => {
  let ctx: S3Ctx;
  beforeAll(async () => {
    if (process.env.DATABASE_URL) ctx = await boot3();
  });
  afterAll(() => shutdown(ctx));
  beforeEach(async () => {
    if (ctx) await resetSwitches(ctx.app);
  });

  const apply = async (over: Record<string, unknown> = {}) => {
    const p = relatedPartyPersona();
    return created(ctx, await newApplicant(ctx, p.customerId, p.name), { amount: '100000.00', tenorMonths: 24, ...over });
  };
  const decisionOf = async (id: string) => (await call(ctx, 'get', `/applications/${id}/decision`, ctx.tokens.paolo)).body as DecisionDto;
  const codes = (d: DecisionDto) => d.reasonCodes.map((r) => r.code);
  const historyOf = async (id: string) => ((await call(ctx, 'get', `/applications/${id}/history`, ctx.tokens.paolo)).body as HistoryEntryDto[]).map((h) => h.toStatus);
  /** Sets the related-party persona's simulated customer row for one test and puts it back afterwards. */
  async function withCustomer<T>(set: string, params: unknown[], run: () => Promise<T>): Promise<T> {
    const p = relatedPartyPersona();
    try {
      await ctx.ds.query(`UPDATE sim_customers SET ${set} WHERE id = $${params.length + 1}`, [...params, p.customerId]);
      return await run();
    } finally {
      await ctx.ds.query(`UPDATE sim_customers SET date_of_birth = $1, monthly_income = $2, employment_years = $3 WHERE id = $4`, [p.dateOfBirth, p.monthlyIncome, p.employmentYears, p.customerId]);
    }
  }

  // ---------------- AC-CMP-01 ----------------
  itDb('AC-CMP-01 a related party whose score and amount would auto-approve is Referred with RF_RELATED_PARTY first', async () => {
    const app = await apply();
    expect(app.status).toBe('Referred');
    expect(app.status).not.toBe('Auto-approved');
    expect(app.referral?.primaryTrigger).toBe('RF_RELATED_PARTY');
    const d = await decisionOf(app.id);
    expect(d).toMatchObject({ outcome: 'refer', band: 'refer' }); // every referral has band refer, as with thin file
    expect(d.score).toBeGreaterThanOrEqual(700);
    expect(codes(d)[0]).toBe('RF_RELATED_PARTY');
    expect(d.ruleResults.every((r) => r.passed)).toBe(true);
  });

  itDb('AC-CMP-01 the same amount for a clean applicant is Auto-approved, so the flag is the only difference', async () => {
    const clean = await created(ctx, await newApplicant(ctx), { amount: '100000.00', tenorMonths: 24 });
    expect(clean.status).toBe('Auto-approved');
    expect(codes(await decisionOf(clean.id))).not.toContain('RF_RELATED_PARTY');
  });

  // ---------------- AC-CMP-02 ----------------
  itDb('AC-CMP-02 a related party under the minimum age is Declined by the knockout, not Referred', async () => {
    await withCustomer('date_of_birth = $1', ['2010-01-01'], async () => {
      const app = await apply();
      expect(app.status).toBe('Declined');
      expect(app.referral).toBeNull();
      const d = await decisionOf(app.id);
      expect(d).toMatchObject({ outcome: 'decline', score: null });
      expect(codes(d)).toContain('KO_AGE');
    });
  });

  itDb('AC-CMP-02 a related party over the debt-to-income cap is Declined by the knockout, not Referred', async () => {
    await withCustomer('monthly_income = $1', ['20000.00'], async () => {
      const app = await apply();
      expect(app.status).toBe('Declined');
      expect(codes(await decisionOf(app.id))).toContain('KO_DTI');
    });
  });

  // ---------------- AC-CMP-03 ----------------
  itDb('AC-CMP-03 RF_RELATED_PARTY ranks before RF_AMOUNT_ABOVE_LIMIT and is the primary trigger', async () => {
    const app = await apply({ amount: '200000.00', tenorMonths: 36 });
    expect(app.status).toBe('Referred');
    expect(app.referral?.primaryTrigger).toBe('RF_RELATED_PARTY');
    expect(codes(await decisionOf(app.id))).toEqual(['RF_RELATED_PARTY', 'RF_AMOUNT_ABOVE_LIMIT']);
    expect(app.referral?.triggers.map((t) => t.code)).toEqual(['RF_RELATED_PARTY', 'RF_AMOUNT_ABOVE_LIMIT']);
  });

  itDb('AC-CMP-03 RF_RELATED_PARTY ranks after RF_BUREAU_UNAVAILABLE when both apply', async () => {
    await setSwitch(ctx.app, 'bureau', 'outage');
    const app = await apply();
    expect(app.status).toBe('Referred');
    expect(app.referral?.primaryTrigger).toBe('RF_BUREAU_UNAVAILABLE');
    const list = codes(await decisionOf(app.id));
    expect(list[0]).toBe('RF_BUREAU_UNAVAILABLE');
    // The KYC/AML service answered, so the flag is known and the code follows the unavailable one.
    expect(list.indexOf('RF_RELATED_PARTY')).toBeGreaterThan(0);
  });

  itDb('AC-CMP-03 the code has staff text and borrower-safe text that mentions no relationship, score or rule', async () => {
    const d = await decisionOf((await apply()).id);
    const entry = d.reasonCodes.find((r) => r.code === 'RF_RELATED_PARTY')!;
    expect(entry.staffText.length).toBeGreaterThan(0);
    expect(entry.borrowerText.length).toBeGreaterThan(0);
    expect(entry.borrowerText).not.toMatch(/relat|insider|party|connected|affiliat|sanction|screening|aml|score|threshold|rule|KO_|SC_|RF_|\b\d{3}\b/i);
  });

  // ---------------- AC-CMP-04 ----------------
  itDb('AC-CMP-04 the case is in the officer\'s referral queue with the code, and not in the approver\'s or loan ops\' lists', async () => {
    const app = await apply();
    const queue = (await call(ctx, 'get', '/queues/referral', ctx.tokens.paolo)).body as QueueRowDto[];
    expect(queue.find((r) => r.applicationId === app.id)?.primaryTrigger).toBe('RF_RELATED_PARTY');
    const approval = (await call(ctx, 'get', '/queues/approval', ctx.tokens.rina)).body as QueueRowDto[];
    expect(approval.map((r) => r.applicationId)).not.toContain(app.id);
    const rina = ((await call(ctx, 'get', '/applications', ctx.tokens.rina)).body as ApplicationDto[]).map((a) => a.id);
    const marco = ((await call(ctx, 'get', '/applications', ctx.tokens.marco)).body as ApplicationDto[]).map((a) => a.id);
    expect(rina).not.toContain(app.id);
    expect(marco).not.toContain(app.id);
    expect((await call(ctx, 'get', `/applications/${app.id}`, ctx.tokens.rina)).status).toBe(403);
    expect((await call(ctx, 'get', `/applications/${app.id}`, ctx.tokens.marco)).status).toBe(403);
    expect((await call(ctx, 'get', '/queues/referral', ctx.tokens.rina)).status).toBe(403);
  });

  itDb('AC-CMP-04 it is recommended and approved like Joel\'s case: same checks, statuses and history trail', async () => {
    const rp = await apply({ amount: '200000.00', tenorMonths: 36 });
    const joel = await joelReferred(ctx);
    for (const id of [rp.id, joel.id]) {
      expect((await recommend(ctx, id, recBody())).status).toBeLessThan(300);
    }
    // the approver now sees it, and approves within her limit
    expect((await call(ctx, 'get', `/applications/${rp.id}`, ctx.tokens.rina)).status).toBe(200);
    for (const id of [rp.id, joel.id]) expect((await approveCase(ctx, id)).status).toBeLessThan(300);
    const rpTrail = await historyOf(rp.id);
    expect(rpTrail).toEqual(await historyOf(joel.id));
    expect(rpTrail.slice(-3)).toEqual(['Referred', 'Recommended', 'Approved']);
    // a related-party referral gets no special step: a second recommendation is refused as for any case
    expect((await recommend(ctx, rp.id, recBody())).status).toBeGreaterThanOrEqual(400);
  });

  itDb('AC-CMP-04 the decision record stores the flag and the code, and a replay returns the same outcome and codes', async () => {
    const app = await apply();
    const stored = await decisionOf(app.id);
    const row = (await ctx.ds.query(`SELECT inputs, reason_codes FROM decision_records WHERE application_id = $1`, [app.id]))[0];
    expect(row.inputs.kyc).toMatchObject({ relatedParty: true });
    expect(row.reason_codes.map((r: { code: string }) => r.code)).toContain('RF_RELATED_PARTY');

    const replay = await call(ctx, 'post', `/applications/${app.id}/decision/replay`, ctx.tokens.paolo);
    expect(replay.status).toBeLessThan(300);
    expect(replay.body.outcome).toBe(stored.outcome);
    expect(replay.body.score).toBe(stored.score);
    expect(replay.body.reasonCodes.map((r: { code: string }) => r.code)).toEqual(codes(stored));
    expect(await decisionOf(app.id)).toEqual(stored); // the record itself is unchanged
    expect((await ctx.ds.query(`SELECT count(*)::int AS n FROM decision_records WHERE application_id = $1`, [app.id]))[0].n).toBe(1);
  });

  itDb('AC-CMP-04 the replay uses the stored flag even if the simulated customer changed afterwards', async () => {
    const app = await apply();
    await withCustomer('monthly_income = $1', ['1000.00'], async () => {
      const replay = await call(ctx, 'post', `/applications/${app.id}/decision/replay`, ctx.tokens.paolo);
      expect(replay.body.outcome).toBe('refer');
      expect(replay.body.reasonCodes.map((r: { code: string }) => r.code)[0]).toBe('RF_RELATED_PARTY');
    });
  });
});
