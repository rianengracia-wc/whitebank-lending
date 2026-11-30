/**
 * S10a independent acceptance tests for the supervisor reports (AC-RPT-01, 02, 04, 05, 06, 07, 08, 09).
 * Black box: the reports are read through GET /reports/funnel|turnaround|decision-mix as the supervisor (Ella).
 * Data is created through the real routes where the timing does not matter, and written straight to the tables
 * with explicit timestamps where it does (case history is append-only, so it is written once, with its time).
 */
import { TENANT_ID, systemClock } from '@whitebank/base';
import { RESTRICTED_DECLINE_CODE } from '@whitebank/core';
import type { DecisionMixReportDto, FunnelReportDto, TurnaroundReportDto } from '@whitebank/core';
import { REPORTS, S3Ctx, HOUR, NOW, Step, ago, at, boot3, call, created, itDb, joelReferred, mkApp, newApplicant, personaApplicant, recBody, recommend, report, reset, shutdown, approveCase, book, PROBLEM, acceptedMaria } from './s10a-support';

const FUNNEL_ZERO = { submitted: 0, referred: 0, approved: 0, declined: 0, booked: 0 };

describe('S10a independent: supervisor reports', () => {
  let ctx: S3Ctx;
  beforeAll(async () => {
    if (process.env.DATABASE_URL) ctx = await boot3();
  });
  afterAll(() => shutdown(ctx));
  beforeEach(async () => {
    jest.spyOn(systemClock, 'now').mockReturnValue(NOW);
    if (ctx) await reset(ctx);
  });
  afterEach(() => jest.restoreAllMocks());

  const funnel = async (q = '') => {
    const res = await report(ctx, 'funnel', q);
    expect(res.status).toBe(200);
    return res.body as FunnelReportDto;
  };
  const turnaround = async (q = '') => {
    const res = await report(ctx, 'turnaround', q);
    expect(res.status).toBe(200);
    return res.body as TurnaroundReportDto;
  };
  const mix = async (q = '') => {
    const res = await report(ctx, 'decision-mix', q);
    expect(res.status).toBe(200);
    return res.body as DecisionMixReportDto;
  };
  const stage = (t: TurnaroundReportDto, s: 'referral' | 'decision' | 'booking') => t.stages.find((x) => x.stage === s)!;

  // ---------------- AC-RPT-01 ----------------
  itDb('AC-RPT-01 the funnel counts follow the stages reached, through the real routes', async () => {
    const maria = await acceptedMaria(ctx); // Auto-approved, offer accepted
    expect((await book(ctx, maria)).status).toBeLessThan(300); // ... and booked
    const joel = await joelReferred(ctx); // Referred
    expect((await recommend(ctx, joel.id, recBody())).status).toBeLessThan(300);
    expect((await approveCase(ctx, joel.id)).status).toBeLessThan(300); // ... then approved by the approver
    await created(ctx, await personaApplicant(ctx, 'age19')); // Declined

    const f = await funnel();
    expect(f.from).toBeNull();
    expect(f.to).toBeNull();
    expect(f.totals).toEqual({ submitted: 3, referred: 1, approved: 2, declined: 1, booked: 1 });
    expect(f.rows).toHaveLength(1);
    expect(f.rows[0]).toMatchObject({ productCode: 'PL', productName: 'Personal loan', submitted: 3, referred: 1, approved: 2, declined: 1, booked: 1 });
  });

  itDb('AC-RPT-01 counts are per product and each stage counts an application once, by history not by current status', async () => {
    const other = (await ctx.ds.query(
      `INSERT INTO products (tenant_id, code, name, min_amount, max_amount, min_tenor_months, max_tenor_months, annual_rate)
       VALUES ($1,'SL','Salary loan','10000.00','100000.00',3,24,'0.1000') RETURNING id`,
      [TENANT_ID],
    ))[0].id as string;
    const t = (h: number) => ago(h * HOUR);
    const run = (...s: [string, number][]): Step[] => s.map(([to, h]) => ({ to, at: t(h) }));
    // PL: booked (no longer Approved), referred then approved, declined.
    await mkApp(ctx, { steps: run(['Submitted', 9], ['Auto-approved', 9], ['Offer accepted', 8], ['Pending booking approval', 7], ['Booked', 6]) });
    await mkApp(ctx, { steps: run(['Submitted', 9], ['Referred', 9], ['Recommended', 8], ['Approved', 7]) });
    await mkApp(ctx, { steps: run(['Submitted', 9], ['Declined', 9]) });
    // SL: one declined, one still only submitted.
    await mkApp(ctx, { productId: other, steps: run(['Submitted', 9], ['Declined', 9]) });
    await mkApp(ctx, { productId: other, steps: run(['Submitted', 9]) });

    const f = await funnel();
    const pl = f.rows.find((r) => r.productCode === 'PL')!;
    const sl = f.rows.find((r) => r.productCode === 'SL')!;
    expect(pl).toMatchObject({ submitted: 3, referred: 1, approved: 2, declined: 1, booked: 1 });
    expect(sl).toMatchObject({ productName: 'Salary loan', submitted: 2, referred: 0, approved: 0, declined: 1, booked: 0 });
    expect(f.totals).toEqual({ submitted: 5, referred: 1, approved: 2, declined: 2, booked: 1 });
  });

  itDb('AC-RPT-01 the date range filters on the submission day, both ends inclusive', async () => {
    const submitted = ['2025-03-14T12:00:00Z', '2025-03-15T12:00:00Z', '2025-03-20T12:00:00Z', '2025-03-31T12:00:00Z', '2025-04-01T12:00:00Z'];
    for (const s of submitted) await mkApp(ctx, { steps: [{ to: 'Submitted', at: at(s) }, { to: 'Declined', at: at(s), by: null }] });

    const inRange = await funnel('?from=2025-03-15&to=2025-03-31');
    expect(inRange).toMatchObject({ from: '2025-03-15', to: '2025-03-31' });
    expect(inRange.totals).toEqual({ ...FUNNEL_ZERO, submitted: 3, declined: 3 });
    expect((await funnel('?from=2025-03-16')).totals.submitted).toBe(3); // 20th, 31st and 1 April
    expect((await funnel('?to=2025-03-15')).totals.submitted).toBe(2); // 14th and 15th
    expect((await funnel()).totals.submitted).toBe(5); // no range is all time
  });

  // ---------------- AC-RPT-02 ----------------
  describe.each(REPORTS)('AC-RPT-02 %s date range validation', (name) => {
    itDb(`AC-RPT-02 ${name}: to before from is 400 with a readable problem`, async () => {
      await mkApp(ctx, { steps: [{ to: 'Submitted', at: ago(HOUR) }] });
      const before = (await ctx.ds.query(`SELECT count(*)::int AS n FROM case_history`))[0].n;
      const res = await report(ctx, name, '?from=2025-03-10&to=2025-03-09');
      expect(res.status).toBe(400);
      expect(res.headers['content-type']).toMatch(PROBLEM);
      expect(typeof res.body.detail === 'string' || typeof res.body.title === 'string').toBe(true);
      expect(JSON.stringify(res.body)).not.toMatch(/stack|QueryFailedError|SELECT /);
      expect(res.body).not.toHaveProperty('rows');
      expect((await ctx.ds.query(`SELECT count(*)::int AS n FROM case_history`))[0].n).toBe(before);
    });

    itDb(`AC-RPT-02 ${name}: a date that is not ISO is 400`, async () => {
      for (const q of ['?from=yesterday', '?to=tomorrow', '?from=10/03/2025', '?from=2025-13-01', '?from=2025-02-30', '?to=2025-03-1']) {
        const res = await report(ctx, name, q);
        expect({ q, status: res.status }).toEqual({ q, status: 400 });
        expect(res.headers['content-type']).toMatch(PROBLEM);
      }
    });

    itDb(`AC-RPT-02 ${name}: the same day as from and to, one side only, or no range are all accepted`, async () => {
      for (const q of ['?from=2025-03-10&to=2025-03-10', '?from=2025-03-10', '?to=2025-03-10', '']) {
        expect({ q, status: (await report(ctx, name, q)).status }).toEqual({ q, status: 200 });
      }
    });

    itDb(`AC-RPT-02 ${name}: a bad range without a token is 401, not 400`, async () => {
      expect((await call(ctx, 'get', `/reports/${name}?from=yesterday`)).status).toBe(401);
    });
  });

  // ---------------- AC-RPT-04 ----------------
  itDb('AC-RPT-04 referred to recommended: median and maximum in seconds, per stage and per user', async () => {
    const t0 = ago(3 * 24 * HOUR);
    const referral = (hours: number, by: 'paolo' | 'rina') =>
      mkApp(ctx, { steps: [{ to: 'Submitted', at: t0 }, { to: 'Referred', at: t0, by: null }, { to: 'Recommended', at: new Date(t0.getTime() + hours * HOUR), by }] });
    for (const h of [1, 2, 9]) await referral(h, 'paolo');
    await referral(4, 'rina');

    const r = stage(await turnaround(), 'referral');
    expect(r).toMatchObject({ count: 4, medianSeconds: 3 * 3600, maxSeconds: 9 * 3600 }); // 1, 2, 4, 9 hours
    const paolo = r.byUser.find((u) => u.userName === 'Paolo Tan')!;
    expect(paolo).toMatchObject({ count: 3, medianSeconds: 2 * 3600, maxSeconds: 9 * 3600 });
    expect(r.byUser.find((u) => u.userName === 'Rina Aquino')).toMatchObject({ count: 1, medianSeconds: 4 * 3600, maxSeconds: 4 * 3600 });
    expect(r.byUser).toHaveLength(2);
  });

  itDb('AC-RPT-04 the decision stage and the booking stage are measured from their own entries and actors', async () => {
    const t0 = ago(3 * 24 * HOUR);
    const plus = (h: number) => new Date(t0.getTime() + h * HOUR);
    // Recommended -> Approved by Rina after 3 h; Recommended -> Declined by Rina after 5 h.
    await mkApp(ctx, { steps: [{ to: 'Submitted', at: t0 }, { to: 'Referred', at: t0, by: null }, { to: 'Recommended', at: t0 }, { to: 'Approved', at: plus(3), by: 'rina' }] });
    await mkApp(ctx, { steps: [{ to: 'Submitted', at: t0 }, { to: 'Referred', at: t0, by: null }, { to: 'Recommended', at: t0 }, { to: 'Declined', at: plus(5), by: 'rina' }] });
    // Offer accepted -> Booked by Ella after 10 minutes.
    await mkApp(ctx, { steps: [{ to: 'Submitted', at: t0 }, { to: 'Auto-approved', at: t0, by: null }, { to: 'Offer accepted', at: t0 }, { to: 'Pending booking approval', at: plus(0.05) }, { to: 'Booked', at: new Date(t0.getTime() + 600_000), by: 'ella' }] });
    // Not ended: excluded from turnaround.
    await mkApp(ctx, { steps: [{ to: 'Submitted', at: t0 }, { to: 'Referred', at: t0, by: null }, { to: 'Recommended', at: t0 }] });

    const t = await turnaround();
    expect(t.stages.map((s) => s.stage)).toEqual(['referral', 'decision', 'booking']);
    expect(stage(t, 'decision')).toMatchObject({ count: 2, medianSeconds: 4 * 3600, maxSeconds: 5 * 3600 });
    expect(stage(t, 'decision').byUser).toEqual([expect.objectContaining({ userName: 'Rina Aquino', count: 2, medianSeconds: 4 * 3600, maxSeconds: 5 * 3600 })]);
    expect(stage(t, 'booking')).toMatchObject({ count: 1, medianSeconds: 600, maxSeconds: 600 });
    expect(stage(t, 'booking').byUser).toEqual([expect.objectContaining({ userName: 'Ella Reyes', count: 1, medianSeconds: 600, maxSeconds: 600 })]);
  });

  itDb('AC-RPT-04 a stage without a target carries turnaround figures and no SLA figure; only the referral stage has one', async () => {
    const t = await turnaround();
    expect(t.stages).toHaveLength(3);
    for (const s of t.stages) {
      expect(typeof s.label).toBe('string');
      expect(s).toEqual(expect.objectContaining({ count: expect.any(Number), medianSeconds: expect.any(Number), maxSeconds: expect.any(Number), byUser: expect.any(Array) }));
    }
    expect(stage(t, 'referral').sla).toBeDefined();
    expect(stage(t, 'decision').sla).toBeUndefined();
    expect(stage(t, 'booking').sla).toBeUndefined();
  });

  // ---------------- AC-RPT-05 ----------------
  itDb('AC-RPT-05 the referral SLA: 24 h and 23 h 59 m 59 s are within target, 24 h and 1 s is not, open past 24 h is counted', async () => {
    const t0 = ago(3 * 24 * HOUR);
    const ended = (seconds: number) =>
      mkApp(ctx, { steps: [{ to: 'Submitted', at: t0 }, { to: 'Referred', at: t0, by: null }, { to: 'Recommended', at: new Date(t0.getTime() + seconds * 1000), by: 'paolo' }] });
    await ended(24 * 3600 - 1); // just inside
    await ended(24 * 3600); // exactly on the boundary: within
    await ended(24 * 3600 + 1); // one second late
    // Still open: one for 25 h (past target), one for 23 h (not past target).
    for (const h of [25, 23]) await mkApp(ctx, { steps: [{ to: 'Submitted', at: ago(h * HOUR) }, { to: 'Referred', at: ago(h * HOUR), by: null }] });

    const r = stage(await turnaround(), 'referral');
    expect(r.sla).toEqual({ targetSeconds: 86400, withinTarget: 2, ended: 3, openPastTarget: 1 });
    expect(r).toMatchObject({ count: 3, maxSeconds: 24 * 3600 + 1 });
  });

  itDb('AC-RPT-05 the three cases of the criterion: exactly 24 h counts, 24 h + 1 s and a referral open for 25 h do not', async () => {
    const t0 = ago(3 * 24 * HOUR);
    for (const s of [24 * 3600, 24 * 3600 + 1]) {
      await mkApp(ctx, { steps: [{ to: 'Submitted', at: t0 }, { to: 'Referred', at: t0, by: null }, { to: 'Recommended', at: new Date(t0.getTime() + s * 1000), by: 'paolo' }] });
    }
    await mkApp(ctx, { steps: [{ to: 'Submitted', at: ago(25 * HOUR) }, { to: 'Referred', at: ago(25 * HOUR), by: null }] });
    const sla = stage(await turnaround(), 'referral').sla!;
    expect({ within: sla.withinTarget, late: sla.ended - sla.withinTarget, open: sla.openPastTarget }).toEqual({ within: 1, late: 1, open: 1 });
  });

  itDb('AC-RPT-05 with no referrals the SLA figures are zero, not an error', async () => {
    expect(stage(await turnaround(), 'referral').sla).toEqual({ targetSeconds: 86400, withinTarget: 0, ended: 0, openPastTarget: 0 });
  });

  // ---------------- AC-RPT-06 ----------------
  itDb('AC-RPT-06 outcomes are counted by decision record and an overridden case counts once', async () => {
    const t = ago(10 * HOUR);
    const base: Step[] = [{ to: 'Submitted', at: t }];
    await mkApp(ctx, { steps: [...base, { to: 'Auto-approved', at: t, by: null }], decision: { outcome: 'auto_approve' } });
    await mkApp(ctx, { steps: [...base, { to: 'Declined', at: t, by: null }], decision: { outcome: 'decline', codes: ['KO_AGE'] } });
    await mkApp(ctx, { steps: [...base, { to: 'Referred', at: t, by: null }], decision: { outcome: 'refer', codes: ['RF_THIN_FILE'] } });
    await mkApp(ctx, { steps: [...base, { to: 'Referred', at: t, by: null }, { to: 'Recommended', at: t }], decision: { outcome: 'refer', codes: ['RF_THIN_FILE'] }, recommended: true });

    const m = await mix();
    expect(m.outcomes).toEqual({ autoApproved: 1, declined: 1, referred: 2 });
    expect(m.overridden).toBe(1);
  });

  itDb('AC-RPT-06 an override made through the real routes is counted, and a case that was only referred is not', async () => {
    const overridden = await joelReferred(ctx);
    expect((await recommend(ctx, overridden.id, recBody())).status).toBeLessThan(300);
    await created(ctx, await personaApplicant(ctx, 'referBand')); // referred, no recommendation
    await created(ctx, await newApplicant(ctx)); // Maria-like auto-approve
    const m = await mix();
    expect(m.outcomes).toEqual({ autoApproved: 1, declined: 0, referred: 2 });
    expect(m.overridden).toBe(1);
  });

  itDb('AC-RPT-06 with no decisions every count is zero', async () => {
    expect(await mix()).toMatchObject({ outcomes: { autoApproved: 0, declined: 0, referred: 0 }, overridden: 0, reasonCodes: [] });
  });

  // ---------------- AC-RPT-07 ----------------
  itDb('AC-RPT-07 reason codes are counted by code for declines and referrals, from the stored decision record', async () => {
    const t = ago(10 * HOUR);
    const sub: Step[] = [{ to: 'Submitted', at: t }];
    await mkApp(ctx, { steps: [...sub, { to: 'Referred', at: t, by: null }], decision: { outcome: 'refer', codes: ['RF_THIN_FILE'] } });
    await mkApp(ctx, { steps: [...sub, { to: 'Referred', at: t, by: null }], decision: { outcome: 'refer', codes: ['RF_THIN_FILE', 'RF_AMOUNT_ABOVE_LIMIT'] } });
    await mkApp(ctx, { steps: [...sub, { to: 'Declined', at: t, by: null }], decision: { outcome: 'decline', codes: ['SC_LOW_SCORE'] } });
    await mkApp(ctx, { steps: [...sub, { to: 'Auto-approved', at: t, by: null }], decision: { outcome: 'auto_approve' } });

    const m = await mix();
    const counts = Object.fromEntries(m.reasonCodes.map((r) => [r.code, r.count]));
    expect(counts).toEqual({ RF_THIN_FILE: 2, RF_AMOUNT_ABOVE_LIMIT: 1, SC_LOW_SCORE: 1 });
    for (const r of m.reasonCodes) expect(r.staffText.length).toBeGreaterThan(0);
  });

  itDb('AC-RPT-07 real decisions: knockout and refer codes from the decision path are counted by code', async () => {
    await created(ctx, await personaApplicant(ctx, 'age19'));
    await created(ctx, await personaApplicant(ctx, 'dti50'));
    await created(ctx, await personaApplicant(ctx, 'dti50'));
    await joelReferred(ctx);
    const counts = Object.fromEntries((await mix()).reasonCodes.map((r) => [r.code, r.count]));
    expect(counts).toMatchObject({ KO_AGE: 1, KO_DTI: 2, RF_THIN_FILE: 1, RF_AMOUNT_ABOVE_LIMIT: 1 });
  });

  // ---------------- AC-RPT-08 ----------------
  itDb('AC-RPT-08 an escalated sanctions decline is one decline under the generic code; no report shows KO_SANCTIONS or the word sanctions', async () => {
    const ramon = await created(ctx, await personaApplicant(ctx, 'ramon'), { amount: '50000.00', tenorMonths: 12 });
    expect(ramon.status).toBe('Declined');
    const t = ago(5 * HOUR);
    await mkApp(ctx, { steps: [{ to: 'Submitted', at: t }, { to: 'Declined', at: t, by: null }], escalated: true });
    await created(ctx, await personaApplicant(ctx, 'age19')); // an ordinary decline keeps its own code

    const m = await mix();
    expect(m.outcomes.declined).toBe(3);
    const counts = Object.fromEntries(m.reasonCodes.map((r) => [r.code, r.count]));
    expect(counts[RESTRICTED_DECLINE_CODE]).toBe(2);
    expect(counts.KO_AGE).toBe(1);
    expect(counts).not.toHaveProperty('KO_SANCTIONS');
    for (const name of REPORTS) {
      const body = JSON.stringify((await report(ctx, name)).body);
      expect({ name, leaks: /KO_SANCTIONS|sanction|screening|watchlist/i.test(body) }).toEqual({ name, leaks: false });
    }
    const f = await funnel();
    expect(f.totals.declined).toBe(3); // the escalated cases are declines in the funnel too
  });

  itDb('AC-RPT-08 Compliance still sees the sanctions code on Ramon\'s case: the report change does not alter F6', async () => {
    const ramon = await created(ctx, await personaApplicant(ctx, 'ramon'), { amount: '50000.00', tenorMonths: 12 });
    await mix();
    const d = (await call(ctx, 'get', `/applications/${ramon.id}/decision`, ctx.tokens.diane)).body;
    expect(d.reasonCodes.map((r: { code: string }) => r.code)).toEqual(['KO_SANCTIONS']);
    expect(JSON.stringify((await call(ctx, 'get', `/applications/${ramon.id}/decision`, ctx.tokens.paolo)).body)).not.toMatch(/KO_SANCTIONS/);
  });

  // ---------------- AC-RPT-09 ----------------
  describe.each(REPORTS)('AC-RPT-09 access to %s', (name) => {
    itDb(`AC-RPT-09 ${name}: the loan officer, approver, loan ops, compliance and demo operator get 403 with no data`, async () => {
      await mkApp(ctx, { steps: [{ to: 'Submitted', at: ago(HOUR) }, { to: 'Declined', at: ago(HOUR), by: null }], decision: { outcome: 'decline', codes: ['KO_AGE'] } });
      for (const user of ['paolo', 'rina', 'marco', 'diane', 'demo'] as const) {
        const res = await report(ctx, name, '', user);
        expect({ user, status: res.status }).toEqual({ user, status: 403 });
        expect(res.headers['content-type']).toMatch(PROBLEM);
        expect(res.body).not.toHaveProperty('totals');
        expect(res.body).not.toHaveProperty('stages');
        expect(res.body).not.toHaveProperty('outcomes');
      }
    });

    itDb(`AC-RPT-09 ${name}: no token is 401`, async () => {
      const res = await call(ctx, 'get', `/reports/${name}`);
      expect(res.status).toBe(401);
      expect(res.body).not.toHaveProperty('totals');
    });

    itDb(`AC-RPT-09 ${name}: the loan ops supervisor is allowed`, async () => {
      expect((await report(ctx, name, '', 'ella')).status).toBe(200);
    });
  });

  itDb('AC-RPT-09 the report answers are aggregates: no application id or applicant name appears', async () => {
    const id = await mkApp(ctx, { steps: [{ to: 'Submitted', at: ago(HOUR) }, { to: 'Declined', at: ago(HOUR), by: null }], decision: { outcome: 'decline', codes: ['KO_AGE'] } });
    for (const name of REPORTS) {
      const body = JSON.stringify((await report(ctx, name)).body);
      expect(body).not.toContain(id);
      expect(body).not.toContain('Test Applicant');
    }
  });
});
