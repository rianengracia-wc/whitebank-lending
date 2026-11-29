import { ConsentsDto } from '@whitebank/core';
import { Ctx, boot, caseAt, consentsOf, f1Case, grant, itDb, one, shutdown } from './s10b-support';
import { SEED_IDS } from '@whitebank/base';

describe('S10b acceptance: consent text versions', () => {
  let ctx: Ctx;
  beforeAll(async () => {
    if (process.env.DATABASE_URL) ctx = await boot();
  });
  afterAll(() => shutdown(ctx));

  itDb('AC-S10B-01 each consent type has a seeded text for v3.2, labelled simulated', async () => {
    const rows: { type: string; text: string; simulated: boolean }[] = await ctx.ds.query(
      `SELECT type, text, simulated FROM consent_texts WHERE version = 'v3.2' ORDER BY type`,
    );
    expect(rows.map((r) => r.type)).toEqual(['credit_check', 'data_processing', 'data_sharing', 'marketing', 'terms']);
    for (const r of rows) {
      expect(r.simulated).toBe(true);
      expect(r.text).toMatch(/SIMULATED SAMPLE TEXT/);
    }
  });

  itDb('AC-S10B-01 the database refuses to change or remove a stored text', async () => {
    await expect(ctx.ds.query(`UPDATE consent_texts SET text = 'changed' WHERE type = 'terms'`)).rejects.toThrow(/append-only/);
    await expect(ctx.ds.query(`DELETE FROM consent_texts WHERE type = 'terms'`)).rejects.toThrow(/append-only/);
    const [row] = await ctx.ds.query(`SELECT text FROM consent_texts WHERE type = 'terms' AND version = 'v3.2'`);
    expect(row.text).toMatch(/SIMULATED SAMPLE TEXT/);
  });

  itDb('AC-S10B-02 a consent keeps the text of its own version after a newer version is seeded', async () => {
    const id = await f1Case(ctx);
    const before = (await consentsOf(ctx, id)).body as ConsentsDto;
    await ctx.ds.query(`INSERT INTO consent_texts (tenant_id, type, version, text) SELECT tenant_id, type, 'v3.3', 'SIMULATED SAMPLE TEXT, newer wording.' FROM consent_texts WHERE version = 'v3.2'`);
    const after = (await consentsOf(ctx, id)).body as ConsentsDto;
    for (const type of ['credit_check', 'data_processing', 'terms']) {
      expect(one(after, type).termsVersion).toBe('v3.2');
      expect(one(after, type).text).toBe(one(before, type).text);
      expect(one(after, type).text).not.toMatch(/newer wording/);
    }
  });

  itDb('AC-S10B-02 a grant records the terms version in force and shows that version text', async () => {
    // A newer rule set names terms v3.3; it is the one in force for new grants (the F1 source of the version).
    await ctx.ds.query(
      `INSERT INTO consent_texts (tenant_id, type, version, text) SELECT tenant_id, type, 'v3.3', 'SIMULATED SAMPLE TEXT, newer wording.' FROM consent_texts WHERE version = 'v3.2' ON CONFLICT DO NOTHING`,
    );
    await ctx.ds.query(
      `INSERT INTO ruleset_versions (id, tenant_id, product_id, version, config, created_at)
       SELECT gen_random_uuid(), tenant_id, product_id, 'v9-terms33', jsonb_set(config, '{termsVersion}', '"v3.3"'), now() + interval '1 hour'
         FROM ruleset_versions WHERE id = $1`,
      [SEED_IDS.ruleSetV2],
    );
    const id = await caseAt(ctx, 'Auto-approved');
    const res = await grant(ctx, id, 'marketing');
    expect(res.status).toBe(200);
    const marketing = one(res.body as ConsentsDto, 'marketing');
    expect(marketing.status).toBe('active');
    expect(marketing.termsVersion).toBe('v3.3');
    expect(marketing.text).toMatch(/newer wording/);
  });

  itDb('AC-S10B-02 a version without a stored text still lists, as "text not on file"', async () => {
    const id = await caseAt(ctx, 'Auto-approved');
    await ctx.ds.query(`UPDATE application_consents SET terms_version = 'v0.9' WHERE application_id = $1 AND type = 'credit_check'`, [id]);
    const res = await consentsOf(ctx, id);
    expect(res.status).toBe(200);
    const credit = one(res.body as ConsentsDto, 'credit_check');
    expect(credit.status).toBe('active');
    expect(credit.termsVersion).toBe('v0.9');
    expect(credit.text).toBe('text not on file');
  });
});
