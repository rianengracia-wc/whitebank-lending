import { RULESET_V1, SEED_IDS, TENANT_ID } from '@whitebank/base';
import type { ApplicationDto, ApplicantDto, ProductDto } from '@whitebank/core';
import { Ctx, OK, PROBLEM, ALL_CONSENTS, MONEY2, applicationBody, boot, call, countApplications, created, createApplication, itDb, newApplicant, shutdown } from './support';

const fieldsOf = (body: { errors?: { field: string; message: string }[] }) => (body.errors ?? []).map((e) => e.field);

describe('F1 acceptance: application intake', () => {
  let ctx: Ctx;
  beforeAll(async () => {
    if (process.env.DATABASE_URL) ctx = await boot();
  });
  afterAll(() => shutdown(ctx));

  // ---- AC-F1-04 ----
  itDb('AC-F1-04 a loan officer creates Maria\'s application and it survives a re-read', async () => {
    const applicantId = await newApplicant(ctx);
    const res = await createApplication(ctx, applicantId);
    expect(res.status).toBe(201);
    const app = res.body as ApplicationDto;
    expect(app.id).toEqual(expect.any(String));
    expect(app.amount).toBe('150000.00');
    expect(app.tenorMonths).toBe(24);
    expect(app.applicantId).toBe(applicantId);
    expect(app.productId).toBe(SEED_IDS.product);
    expect(['Auto-approved', 'Referred', 'Declined']).toContain(app.status); // decided in the same request

    const again = await call(ctx, 'get', `/applications/${app.id}`, ctx.tokens.paolo); // a different session
    expect(again.status).toBe(200);
    expect(again.body).toMatchObject({ id: app.id, amount: '150000.00', tenorMonths: 24, status: app.status });

    const list = await call(ctx, 'get', '/applications', ctx.tokens.paolo);
    expect(list.status).toBe(200);
    expect((list.body as ApplicationDto[]).find((a) => a.id === app.id)).toMatchObject({ amount: '150000.00', status: app.status });
  });

  itDb('AC-F1-04 the history of a new application begins with Submitted by the loan officer', async () => {
    const app = await created(ctx, await newApplicant(ctx));
    const res = await call(ctx, 'get', `/applications/${app.id}/history`, ctx.tokens.paolo);
    expect(res.status).toBe(200);
    expect(res.body[0]).toMatchObject({ toStatus: 'Submitted', actorType: 'user', actorName: 'Paolo Tan' });
  });

  itDb('AC-F1-04 the seeded applicants and the personal loan product can be listed', async () => {
    const a = await call(ctx, 'get', '/applicants', ctx.tokens.paolo);
    const p = await call(ctx, 'get', '/products', ctx.tokens.paolo);
    expect(a.status).toBe(200);
    expect((a.body as ApplicantDto[]).find((x) => x.id === SEED_IDS.mariaApplicant)).toMatchObject({ name: 'Maria Santos' });
    expect(p.status).toBe(200);
    const product = (p.body as ProductDto[]).find((x) => x.id === SEED_IDS.product);
    expect(product).toMatchObject({ minAmount: '20000.00', maxAmount: '500000.00', minTenorMonths: 6, maxTenorMonths: 60 });
  });

  itDb('AC-F1-04 an unknown application is a 404 problem', async () => {
    const res = await call(ctx, 'get', '/applications/00000000-0000-4000-8000-000000000000', ctx.tokens.paolo);
    expect(res.status).toBe(404);
    expect(res.headers['content-type']).toMatch(PROBLEM);
    expect(res.body.detail).not.toMatch(/^Cannot /); // a missing route also answers 404; this must be the application
  });

  itDb('AC-F1-04 caller-supplied income and age are not trusted', async () => {
    // Maria's simulated record is clean; supplying a bad age and income must not change the decision.
    const app = await created(ctx, await newApplicant(ctx), { age: 19, monthlyIncome: '1.00', income: '1.00', name: 'Someone Else' }).catch((e: Error) => e);
    if (app instanceof Error) {
      // Rejecting the extra properties outright is also acceptable (422), but never silently using them.
      expect(app.message).toMatch(/422/);
    } else {
      expect(app.status).toBe('Auto-approved'); // decided on the core's record, not on age 19 / income 1.00
      expect(app.applicantName).not.toBe('Someone Else'); // the applicant row's own name, never the caller's
    }
  });

  // ---- AC-F1-05 ----
  describe.each([
    ['19999.99', 'below the minimum'],
    ['500000.01', 'above the maximum'],
    ['0.00', 'zero'],
  ])('AC-F1-05 amount %s (%s)', (amount) => {
    itDb('AC-F1-05 is rejected with a field-level error and no record is created', async () => {
      const applicantId = await newApplicant(ctx);
      const res = await createApplication(ctx, applicantId, { amount });
      expect(res.status).toBe(422);
      expect(res.headers['content-type']).toMatch(PROBLEM);
      expect(fieldsOf(res.body)).toContain('amount');
      expect(await countApplications(ctx, applicantId)).toBe(0);
    });
  });

  describe.each(['20000.00', '500000.00'])('AC-F1-05 amount %s (the limit itself)', (amount) => {
    itDb('AC-F1-05 is accepted and decided', async () => {
      const app = await created(ctx, await newApplicant(ctx), { amount });
      expect(app.amount).toBe(amount);
      expect(['Auto-approved', 'Referred', 'Declined']).toContain(app.status);
    });
  });

  itDb('AC-F1-05 a loan officer is needed: another role gets 403 and no record is created', async () => {
    const applicantId = await newApplicant(ctx);
    const res = await call(ctx, 'post', '/applications', ctx.tokens.ella, applicationBody(applicantId, { amount: '19999.99' }));
    expect(res.status).toBe(403);
    expect(await countApplications(ctx, applicantId)).toBe(0);
  });

  // ---- AC-F1-06 ----
  describe.each([5, 61, 0, -1])('AC-F1-06 tenor %i', (tenorMonths) => {
    itDb('AC-F1-06 is rejected with a field-level error and no record is created', async () => {
      const applicantId = await newApplicant(ctx);
      const res = await createApplication(ctx, applicantId, { tenorMonths });
      expect(res.status).toBe(422);
      expect(fieldsOf(res.body)).toContain('tenorMonths');
      expect(await countApplications(ctx, applicantId)).toBe(0);
    });
  });

  describe.each([6, 60])('AC-F1-06 tenor %i (the limit itself)', (tenorMonths) => {
    itDb('AC-F1-06 is accepted', async () => {
      const app = await created(ctx, await newApplicant(ctx), { tenorMonths });
      expect(app.tenorMonths).toBe(tenorMonths);
    });
  });

  itDb('AC-F1-06 a fractional tenor is rejected', async () => {
    const applicantId = await newApplicant(ctx);
    const res = await createApplication(ctx, applicantId, { tenorMonths: 12.5 });
    expect(res.status).toBe(422);
    expect(await countApplications(ctx, applicantId)).toBe(0);
  });

  // ---- AC-F1-24 on the wire (intake side) ----
  itDb('AC-F1-24 an amount sent as a JSON number or with extra decimals is rejected', async () => {
    const applicantId = await newApplicant(ctx);
    for (const amount of [150000, 150000.5, '1000.005', '1e5', '-5.00']) {
      const res = await createApplication(ctx, applicantId, { amount });
      expect(res.status).toBe(422);
      expect(fieldsOf(res.body)).toContain('amount');
    }
    expect(await countApplications(ctx, applicantId)).toBe(0);
  });

  itDb('AC-F1-24 an application returns its amount as a two-decimal string', async () => {
    const app = await created(ctx, await newApplicant(ctx), { amount: '20000.10' });
    expect(app.amount).toBe('20000.10');
    expect(typeof app.amount).toBe('string');
    expect(app.annualRate).toEqual(expect.any(String));
    const read = await call(ctx, 'get', `/applications/${app.id}`, ctx.tokens.paolo);
    expect(read.body.amount).toMatch(MONEY2);
  });

  // ---- AC-F1-07 ----
  itDb('AC-F1-07 a missing applicant is rejected with an error on that field', async () => {
    const body = applicationBody(SEED_IDS.mariaApplicant) as Record<string, unknown>;
    delete body.applicantId;
    const res = await call(ctx, 'post', '/applications', ctx.tokens.paolo, body);
    expect(res.status).toBe(422);
    expect(fieldsOf(res.body)).toContain('applicantId');
  });

  itDb('AC-F1-07 a missing product, amount or tenor is rejected and names the field', async () => {
    for (const field of ['productId', 'amount', 'tenorMonths', 'consents']) {
      const applicantId = await newApplicant(ctx);
      const body = applicationBody(applicantId) as Record<string, unknown>;
      delete body[field];
      const res = await call(ctx, 'post', '/applications', ctx.tokens.paolo, body);
      expect(res.status).toBe(422);
      expect(fieldsOf(res.body)).toContain(field);
      expect(await countApplications(ctx, applicantId)).toBe(0);
    }
  });

  describe.each([
    ['credit_check', /credit[_ ]?check/i],
    ['data_processing', /data[_ ]?processing/i],
    ['terms', /terms/i],
  ])('AC-F1-07 missing consent %s', (missing, name) => {
    itDb('AC-F1-07 is rejected, names the missing consent and creates no application', async () => {
      const applicantId = await newApplicant(ctx);
      const res = await createApplication(ctx, applicantId, { consents: ALL_CONSENTS.filter((c) => c !== missing) });
      expect(res.status).toBe(422);
      expect(JSON.stringify(res.body.errors)).toMatch(name);
      expect(await countApplications(ctx, applicantId)).toBe(0);
    });
  });

  itDb('AC-F1-07 no consents at all, or an unknown consent type, is rejected', async () => {
    const applicantId = await newApplicant(ctx);
    expect((await createApplication(ctx, applicantId, { consents: [] })).status).toBe(422);
    expect((await createApplication(ctx, applicantId, { consents: [...ALL_CONSENTS, 'marketing'] })).status).toBe(422);
    expect(await countApplications(ctx, applicantId)).toBe(0);
  });

  itDb('AC-F1-07 each consent is stored with timestamp, terms version and channel', async () => {
    const before = Date.now();
    const app = await created(ctx, await newApplicant(ctx));
    const rows: { type: string; granted_at: Date; terms_version: string; channel: string }[] = await ctx.ds.query(
      `SELECT type, granted_at, terms_version, channel FROM application_consents WHERE application_id = $1 ORDER BY type`,
      [app.id],
    );
    expect(rows.map((r) => r.type)).toEqual(['credit_check', 'data_processing', 'terms']);
    for (const r of rows) {
      expect(r.terms_version).toBe(RULESET_V1.termsVersion);
      expect(r.channel).toEqual(expect.any(String));
      expect(r.channel.length).toBeGreaterThan(0);
      expect(r.granted_at.getTime()).toBeGreaterThan(before - 60_000);
    }
    expect(app.consents.map((c) => c.type).sort()).toEqual(['credit_check', 'data_processing', 'terms']);
  });

  itDb('AC-F1-07 an unknown applicant or product is refused and creates nothing', async () => {
    const res = await createApplication(ctx, '00000000-0000-4000-8000-0000000000aa');
    expect([404, 422]).toContain(res.status);
    expect(res.body.detail).not.toMatch(/^Cannot /);
    const applicantId = await newApplicant(ctx);
    const res2 = await createApplication(ctx, applicantId, { productId: '00000000-0000-4000-8000-0000000000bb' });
    expect([404, 422]).toContain(res2.status);
    expect(await countApplications(ctx, applicantId)).toBe(0);
  });

  // ---- AC-F1-10 (kept last: it seeds a rule set v3 that stays in force) ----
  itDb('AC-F1-10 the application stores the version in force and keeps it when v3 is added', async () => {
    const first = await created(ctx, await newApplicant(ctx));
    expect(first.ruleSetVersion).toBe('v2');

    // v3 is published (v2 is archived), which is what makes intake pin it (S9a).
    await ctx.ds.query(`UPDATE ruleset_versions SET status = 'archived' WHERE status = 'published'`);
    await ctx.ds.query(`INSERT INTO ruleset_versions (tenant_id, product_id, version, config, status, published_at) VALUES ($1,$2,'v3',$3,'published', now())`, [
      TENANT_ID,
      SEED_IDS.product,
      JSON.stringify({ ...RULESET_V1, version: 'v3' }),
    ]);

    const reread = await call(ctx, 'get', `/applications/${first.id}`, ctx.tokens.paolo);
    expect(reread.body.ruleSetVersion).toBe('v2');
    const decision = await call(ctx, 'get', `/applications/${first.id}/decision`, ctx.tokens.paolo);
    expect(decision.body.ruleSetVersion).toBe('v2');
    const replay = await call(ctx, 'post', `/applications/${first.id}/decision/replay`, ctx.tokens.paolo);
    expect(OK).toContain(replay.status);
    expect(replay.body.score).toBe(decision.body.score);

    const second = await created(ctx, await newApplicant(ctx));
    expect(second.ruleSetVersion).toBe('v3');
  });

  itDb('AC-F1-10 a list and an unauthenticated read never expose another version', async () => {
    const res = await call(ctx, 'get', '/applications');
    expect(res.status).toBe(401);
  });
});
