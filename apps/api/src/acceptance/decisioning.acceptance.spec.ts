import { TEST_PERSONAS, SEED_IDS } from '@whitebank/base';
import type { ApplicationDto, DecisionDto, HistoryEntryDto } from '@whitebank/core';
import { Ctx, OK, boot, call, countRows, created, historyCount, itDb, newApplicant, personaApplicant, shutdown } from './support';
import { signIn } from '../test-utils';

describe('F1 acceptance: decisioning', () => {
  let ctx: Ctx;
  beforeAll(async () => {
    if (process.env.DATABASE_URL) ctx = await boot();
  });
  afterAll(() => shutdown(ctx));

  // A sanctions decline is escalated to Compliance, so only Diane reads its KO_SANCTIONS and rule results (AC-S3-19); everyone else reads a redacted view.
  const decisionOf = async (id: string, token: string = ctx.tokens.paolo): Promise<DecisionDto> => {
    const res = await call(ctx, 'get', `/applications/${id}/decision`, token);
    expect(res.status).toBe(200);
    return res.body as DecisionDto;
  };
  const codes = (d: DecisionDto) => d.reasonCodes.map((r) => r.code);

  /** Sets a persona's simulated customer row for one test and puts it back afterwards. */
  async function withCustomer<T>(key: keyof typeof TEST_PERSONAS, set: string, params: unknown[], run: () => Promise<T>): Promise<T> {
    const p = TEST_PERSONAS[key];
    try {
      await ctx.ds.query(`UPDATE sim_customers SET ${set} WHERE id = $${params.length + 1}`, [...params, p.customerId]);
      return await run();
    } finally {
      await ctx.ds.query(`UPDATE sim_customers SET date_of_birth = $1, monthly_income = $2, employment_years = $3 WHERE id = $4`, [
        p.dateOfBirth,
        p.monthlyIncome,
        p.employmentYears,
        p.customerId,
      ]);
    }
  }
  // The API computes age on the Manila calendar date, so the test builds its birth dates from the same date.
  const yearsAgo = (years: number, extraDays = 0): string => {
    const d = new Date(`${new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Manila' })}T00:00:00Z`);
    d.setUTCFullYear(d.getUTCFullYear() - years);
    d.setUTCDate(d.getUTCDate() + extraDays);
    return d.toISOString().slice(0, 10);
  };

  // ---- AC-F1-11 ----
  describe.each([
    ['age19', 'KO_AGE', 'age'],
    ['age66', 'KO_AGE', 'age'],
    ['sanctionsHit', 'KO_SANCTIONS', 'sanctions'],
    ['existingDefault', 'KO_DEFAULT', 'existing_default'],
    ['dti50', 'KO_DTI', 'debt_to_income'],
  ] as const)('AC-F1-11 knockout %s', (persona, code, rule) => {
    itDb(`AC-F1-11 ${persona} is declined with ${code} before any score`, async () => {
      const app = await created(ctx, await personaApplicant(ctx, persona), { amount: '100000.00' });
      expect(app.status).toBe('Declined');
      const d = await decisionOf(app.id, persona === 'sanctionsHit' ? await signIn(ctx.app, 'diane') : ctx.tokens.paolo);
      expect(d.outcome).toBe('decline');
      expect(codes(d)).toContain(code);
      expect(d.score).toBeNull();
      expect(d.grade).toBeNull();
      expect(d.ruleResults.find((r) => r.rule === rule)?.passed).toBe(false);
    });
  });

  itDb('AC-F1-11 a clean applicant passes every knockout and is scored', async () => {
    const app = await created(ctx, await newApplicant(ctx));
    const d = await decisionOf(app.id);
    expect(d.ruleResults.length).toBeGreaterThanOrEqual(4);
    expect(d.ruleResults.every((r) => r.passed)).toBe(true);
    expect(d.score).not.toBeNull();
  });

  itDb('AC-F1-11 debt-to-income exactly 45% passes and just above 45% declines', async () => {
    const applicant = await personaApplicant(ctx, 'score700'); // obligations 27,000.00
    await withCustomer('score700', 'monthly_income = $1', ['60000.00'], async () => {
      const at = await created(ctx, applicant, { amount: '100000.00' });
      const d = await decisionOf(at.id);
      expect(d.ruleResults.find((r) => r.rule === 'debt_to_income')?.passed).toBe(true);
      expect(d.score).not.toBeNull();
    });
    const applicant2 = await personaApplicant(ctx, 'score700');
    await withCustomer('score700', 'monthly_income = $1', ['59999.99'], async () => {
      const above = await created(ctx, applicant2, { amount: '100000.00' });
      expect(above.status).toBe('Declined');
      expect(codes(await decisionOf(above.id))).toContain('KO_DTI');
    });
  });

  itDb('AC-F1-11 age 21 and 65 pass the age knockout, 20 and 66 decline', async () => {
    const run = async (dob: string) =>
      withCustomer('score700', 'date_of_birth = $1', [dob], async () => {
        const app = await created(ctx, await personaApplicant(ctx, 'score700'), { amount: '100000.00' });
        return { app, d: await decisionOf(app.id) };
      });
    for (const dob of [yearsAgo(21), yearsAgo(66, 1)]) {
      const { d } = await run(dob);
      expect(d.ruleResults.find((r) => r.rule === 'age')?.passed).toBe(true);
    }
    for (const dob of [yearsAgo(21, 1), yearsAgo(66)]) {
      const { app, d } = await run(dob);
      expect(app.status).toBe('Declined');
      expect(codes(d)).toContain('KO_AGE');
    }
  });

  itDb('AC-F1-11 a knockout decline is also refused for a wrong role (unauthorized)', async () => {
    const res = await call(ctx, 'post', '/applications', ctx.tokens.rina, {
      applicantId: await personaApplicant(ctx, 'age19'),
      productId: SEED_IDS.product,
      amount: '100000.00',
      tenorMonths: 24,
      consents: ['credit_check', 'data_processing', 'terms'],
    });
    expect(res.status).toBe(403);
  });

  // ---- AC-F1-12 ----
  itDb('AC-F1-12 Maria scores 742 grade A and is auto-approved', async () => {
    const app = await created(ctx, await newApplicant(ctx));
    expect(app.status).toBe('Auto-approved');
    const d = await decisionOf(app.id);
    expect(d.score).toBe(742);
    expect(d.grade).toBe('A');
    expect(d.outcome).toBe('auto_approve');
    expect(d.band).toBe('approve');
    expect(d.ruleResults.every((r) => r.passed)).toBe(true);
    const points = d.factorPoints.map((f) => f.points);
    for (const p of [60, 40, 30, 20, 12]) expect(points).toContain(p);
    const sum = points.reduce((a, b) => a + b, 0);
    expect([742, 742 - 580]).toContain(sum); // the base 580 may or may not be listed as a factor
    expect(d.scorecardVersion).toBe('v1');
  });

  itDb('AC-F1-12 the seeded Maria applicant itself is decided the same way (first open application)', async () => {
    const app = await created(ctx, SEED_IDS.mariaApplicant);
    expect(app.status).toBe('Auto-approved');
    expect(app.applicantName).toBe('Maria Santos');
    expect((await decisionOf(app.id)).score).toBe(742);
  });

  itDb('AC-F1-12 a thin-file applicant gets the lower points of scorecard v1 (Joel scores 612)', async () => {
    const app = await created(ctx, await personaApplicant(ctx, 'joel'), { amount: '100000.00' });
    const d = await decisionOf(app.id);
    expect(d.score).toBe(612);
    expect(d.grade).toBe('C');
    expect(app.status).toBe('Referred');
  });

  // ---- AC-F1-13 ----
  itDb('AC-F1-13 score 700 auto-approves', async () => {
    const app = await created(ctx, await personaApplicant(ctx, 'score700'), { amount: '100000.00' });
    expect((await decisionOf(app.id)).score).toBe(700);
    expect(app.status).toBe('Auto-approved');
  });

  itDb('AC-F1-13 a score just below 700 (680) refers with RF_GREY_ZONE', async () => {
    // income 60,000.00 puts DTI at 45% for obligations 27,000.00: -10 instead of +10 points.
    await withCustomer('score700', 'monthly_income = $1', ['60000.00'], async () => {
      const app = await created(ctx, await personaApplicant(ctx, 'score700'), { amount: '100000.00' });
      const d = await decisionOf(app.id);
      expect(d.score).toBe(680);
      expect(app.status).toBe('Referred');
      expect(codes(d)).toContain('RF_GREY_ZONE');
    });
  });

  itDb('AC-F1-13 a refer-band score (646) refers with RF_GREY_ZONE', async () => {
    const app = await created(ctx, await personaApplicant(ctx, 'referBand'), { amount: '100000.00' });
    const d = await decisionOf(app.id);
    expect(d.score).toBe(646);
    expect(d.band).toBe('refer');
    expect(app.status).toBe('Referred');
    expect(codes(d)).toContain('RF_GREY_ZONE');
  });

  itDb('AC-F1-13 amount 150000.00 auto-approves and 150000.01 refers with RF_AMOUNT_ABOVE_LIMIT', async () => {
    const at = await created(ctx, await newApplicant(ctx), { amount: '150000.00' });
    expect(at.status).toBe('Auto-approved');
    const above = await created(ctx, await newApplicant(ctx), { amount: '150000.01' });
    expect(above.status).toBe('Referred');
    const d = await decisionOf(above.id);
    expect(codes(d)).toContain('RF_AMOUNT_ABOVE_LIMIT');
    expect(d.score).toBe(742); // still scored: it is the amount that refers
  });

  // ---- AC-F1-14 ----
  itDb('AC-F1-14 every decline and referral carries a known reason code with staff and borrower text', async () => {
    const KNOWN = ['KO_AGE', 'KO_SANCTIONS', 'KO_DEFAULT', 'KO_DTI', 'SC_LOW_SCORE', 'RF_GREY_ZONE', 'RF_AMOUNT_ABOVE_LIMIT'];
    const declined = await created(ctx, await personaApplicant(ctx, 'age19'));
    const referred = await created(ctx, await personaApplicant(ctx, 'referBand'));
    for (const a of [declined, referred]) {
      const d = await decisionOf(a.id);
      expect(d.reasonCodes.length).toBeGreaterThanOrEqual(1);
      for (const r of d.reasonCodes) {
        expect(KNOWN).toContain(r.code);
        expect(r.staffText.length).toBeGreaterThan(0);
        expect(r.borrowerText.length).toBeGreaterThan(0);
      }
    }
  });

  itDb('AC-F1-14 borrower text never shows the score, a threshold or a rule name, and sanctions are not mentioned', async () => {
    const ids: { app: ApplicationDto; score: number | null }[] = [];
    for (const p of ['age19', 'sanctionsHit', 'existingDefault', 'dti50', 'referBand'] as const) {
      const app = await created(ctx, await personaApplicant(ctx, p));
      ids.push({ app, score: (await decisionOf(app.id)).score });
    }
    const referredAbove = await created(ctx, await newApplicant(ctx), { amount: '150000.01' });
    ids.push({ app: referredAbove, score: 742 });
    for (const { app, score } of ids) {
      for (const r of (await decisionOf(app.id)).reasonCodes) {
        expect(r.borrowerText).not.toMatch(/sanction|screening|AML|watch ?list/i);
        expect(r.borrowerText).not.toMatch(/KO_|SC_|RF_|knockout|debt-to-income|scorecard|threshold|grey|default/i);
        expect(r.borrowerText).not.toMatch(/\b\d{3}\b/); // no score or threshold number
        if (score !== null) expect(r.borrowerText).not.toContain(String(score));
      }
    }
  });

  itDb('AC-F1-14 a wrong role or missing token cannot read the decision of a case', async () => {
    const app = await created(ctx, await personaApplicant(ctx, 'age19'));
    expect((await call(ctx, 'get', `/applications/${app.id}/decision`)).status).toBe(401);
    expect((await call(ctx, 'get', `/applications/${app.id}/decision`, ctx.tokens.marco)).status).toBe(403); // loan ops: only from Offer accepted
  });

  // ---- AC-F1-15 ----
  itDb('AC-F1-15 the decision record holds every required field', async () => {
    const app = await created(ctx, await newApplicant(ctx));
    const res = await call(ctx, 'get', `/applications/${app.id}/decision`, ctx.tokens.paolo);
    expect(res.status).toBe(200);
    const d = res.body as DecisionDto;
    expect(d).toMatchObject({ applicationId: app.id, ruleSetVersion: 'v2', scorecardVersion: 'v1', score: 742, grade: 'A', outcome: 'auto_approve', simulated: true });
    expect(d.band).toBe('approve');
    expect(d.ruleResults.map((r) => r.rule).sort()).toEqual(['age', 'debt_to_income', 'existing_default', 'sanctions']);
    expect(d.factorPoints.length).toBeGreaterThanOrEqual(5);
    expect(Array.isArray(d.reasonCodes)).toBe(true);
    expect(Number.isNaN(Date.parse(d.createdAt))).toBe(false);
    // the inputs snapshot is stored with the record
    const row = (await ctx.ds.query(`SELECT inputs FROM decision_records WHERE application_id = $1`, [app.id]))[0];
    expect(row.inputs).toMatchObject({ application: { amount: '150000.00', tenorMonths: 24 } });
    expect(row.inputs.customer).toBeDefined();
    expect(row.inputs.bureau).toBeDefined();
    expect(row.inputs.kyc).toBeDefined();
  });

  itDb('AC-F1-15 one decision creates exactly one record and repeated reads return the same one', async () => {
    const app = await created(ctx, await newApplicant(ctx));
    const a = await decisionOf(app.id);
    const b = await decisionOf(app.id);
    expect(b.id).toBe(a.id);
    expect(await countRows(ctx, 'decision_records', app.id)).toBe(1);
    expect(await countRows(ctx, 'decision_records', (await created(ctx, await personaApplicant(ctx, 'age19'))).id)).toBe(1);
  });

  itDb('AC-F1-15 an unknown application has no decision (404) and a missing token is 401', async () => {
    expect((await call(ctx, 'get', '/applications/00000000-0000-4000-8000-000000000000/decision', ctx.tokens.paolo)).status).toBe(404);
    expect((await call(ctx, 'get', '/applications/00000000-0000-4000-8000-000000000000/decision')).status).toBe(401);
  });

  // ---- AC-F1-16 ----
  itDb('AC-F1-16 replay reproduces Maria\'s score and outcome without changing the record', async () => {
    const app = await created(ctx, await newApplicant(ctx));
    const stored = await decisionOf(app.id);
    const history = await historyCount(ctx, app.id);
    const res = await call(ctx, 'post', `/applications/${app.id}/decision/replay`, ctx.tokens.paolo);
    expect(OK).toContain(res.status);
    expect(res.body.score).toBe(742);
    expect(res.body.outcome).toBe(stored.outcome);
    expect(await decisionOf(app.id)).toEqual(stored);
    expect(await countRows(ctx, 'decision_records', app.id)).toBe(1);
    expect(await historyCount(ctx, app.id)).toBe(history);
  });

  itDb('AC-F1-16 replay of a knockout decline gives the same outcome and no score', async () => {
    const app = await created(ctx, await personaApplicant(ctx, 'dti50'));
    const stored = await decisionOf(app.id);
    const res = await call(ctx, 'post', `/applications/${app.id}/decision/replay`, ctx.tokens.paolo);
    expect(OK).toContain(res.status);
    expect(res.body.outcome).toBe('decline');
    expect(res.body.score).toBeNull();
    expect(await decisionOf(app.id)).toEqual(stored);
  });

  itDb('AC-F1-16 replay uses the stored inputs even if the simulated customer changed afterwards', async () => {
    const app = await created(ctx, await personaApplicant(ctx, 'score700'), { amount: '100000.00' });
    await withCustomer('score700', 'monthly_income = $1', ['1000.00'], async () => {
      const res = await call(ctx, 'post', `/applications/${app.id}/decision/replay`, ctx.tokens.paolo);
      expect(OK).toContain(res.status);
      expect(res.body.score).toBe(700);
      expect(res.body.outcome).toBe('auto_approve');
    });
  });

  itDb('AC-F1-16 replay is refused without a token (401) and for an unknown application (404)', async () => {
    const app = await created(ctx, await newApplicant(ctx));
    expect((await call(ctx, 'post', `/applications/${app.id}/decision/replay`)).status).toBe(401);
    expect((await call(ctx, 'post', '/applications/00000000-0000-4000-8000-000000000000/decision/replay', ctx.tokens.paolo)).status).toBe(404);
  });

  // ---- AC-F1-28 (decision side: the system actor) ----
  itDb('AC-F1-28 the decision is recorded in the history by the system, labelled simulated', async () => {
    const app = await created(ctx, await newApplicant(ctx));
    const res = await call(ctx, 'get', `/applications/${app.id}/history`, ctx.tokens.paolo);
    const entries = res.body as HistoryEntryDto[];
    const decided = entries.find((e) => e.toStatus === 'Auto-approved');
    expect(decided).toMatchObject({ actorType: 'system', fromStatus: 'Submitted', simulated: true });
  });
});
