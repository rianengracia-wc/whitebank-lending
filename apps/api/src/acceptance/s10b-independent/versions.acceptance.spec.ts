import { ALL_CONSENT_TYPES, TEXT_NOT_ON_FILE } from '@whitebank/core';
import { SEED_IDS, TENANT_ID } from '@whitebank/base';
import { S3Ctx, boot3, consentOf, consentsOf, created, fixture, grant, itDb, newApplicant, ok, shutdown } from './s10b-support';

describe('S10b independent acceptance: consent text versions', () => {
  let ctx: S3Ctx;
  beforeAll(async () => { ctx = await boot3(); }, 60_000);
  afterAll(() => shutdown(ctx));

  itDb('AC-S10B-02 a consent keeps its own version text after a newer version is seeded; a grant records the version in force; a version without a text still lists', async () => {
    const app = await created(ctx, await newApplicant(ctx));
    const before = await consentsOf(ctx, app.id);
    const f1Rows = await ctx.ds.query(`SELECT type, granted_at, terms_version, channel FROM application_consents WHERE application_id = $1 ORDER BY type`, [app.id]);
    for (const t of ['credit_check', 'data_processing', 'terms']) expect(before.consents.find((c) => c.type === t)!.text).toEqual(expect.any(String));

    // a newer version's texts are seeded afterwards
    for (const type of ALL_CONSENT_TYPES) {
      await ctx.ds.query(`INSERT INTO consent_texts (tenant_id, type, version, text, simulated) VALUES ($1,$2,'v3.3',$3,true)`, [TENANT_ID, type, `NEW v3.3 text for ${type}`]);
    }
    const after = await consentsOf(ctx, app.id);
    for (const t of ['credit_check', 'data_processing', 'terms']) {
      const c = after.consents.find((x) => x.type === t)!;
      expect(c.termsVersion).toBe('v3.2');
      expect(c.text).toBe(before.consents.find((x) => x.type === t)!.text);
      expect(c.text).not.toContain('v3.3');
    }
    expect(await ctx.ds.query(`SELECT type, granted_at, terms_version, channel FROM application_consents WHERE application_id = $1 ORDER BY type`, [app.id])).toEqual(f1Rows);

    // the active rule set now names v3.3: a grant records v3.3 and shows its text
    await ctx.ds.query(
      `INSERT INTO ruleset_versions (tenant_id, product_id, version, config, created_at)
       SELECT tenant_id, product_id, 'v3.3-terms', config || jsonb_build_object('termsVersion', 'v3.3', 'version', 'v3.3-terms'), now() + interval '2 minutes'
       FROM ruleset_versions WHERE id = $1`,
      [SEED_IDS.ruleSetV2],
    );
    expect(ok((await grant(ctx, app.id, 'marketing')).status)).toBe(true);
    const marketing = await consentOf(ctx, app.id, 'marketing');
    expect(marketing.termsVersion).toBe('v3.3');
    expect(marketing.text).toBe('NEW v3.3 text for marketing');
    expect(marketing.trail.at(-1)!.termsVersion).toBe('v3.3');
    // the older consents still show v3.2
    expect((await consentOf(ctx, app.id, 'credit_check')).termsVersion).toBe('v3.2');

    // a consent recorded under a version with no stored text still lists
    const odd = await fixture(ctx, 'Auto-approved', { ruleSetId: SEED_IDS.ruleSetV1 });
    await ctx.ds.query(`UPDATE application_consents SET terms_version = 'v0.0' WHERE application_id = $1 AND type = 'credit_check'`, [odd]);
    const cc = await consentOf(ctx, odd, 'credit_check');
    expect(cc.termsVersion).toBe('v0.0');
    expect(cc.status).toBe('active');
    expect(cc.text).toBe(TEXT_NOT_ON_FILE);
    expect((await consentsOf(ctx, odd)).consents).toHaveLength(5);
  });
});
