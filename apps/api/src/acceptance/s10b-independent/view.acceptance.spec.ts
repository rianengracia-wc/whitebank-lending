import { ApplicationDto, ALL_CONSENT_TYPES } from '@whitebank/core';
import { S3Ctx, boot3, call, consentsOf, created, escalated, fixture, grant, itDb, newApplicant, ok, revoke, shutdown, view } from './s10b-support';
import { randomUUID } from 'node:crypto';

describe('S10b independent acceptance: texts and the consents view', () => {
  let ctx: S3Ctx;
  beforeAll(async () => { ctx = await boot3(); }, 60_000);
  afterAll(() => shutdown(ctx));

  itDb('AC-S10B-01 each type has a simulated text for v3.2 and the database refuses to change or delete it', async () => {
    const rows = await ctx.ds.query(`SELECT type, version, text, simulated FROM consent_texts WHERE version = 'v3.2'`);
    expect(rows.map((r: { type: string }) => r.type).sort()).toEqual([...ALL_CONSENT_TYPES].sort());
    for (const r of rows) {
      expect(r.text).toEqual(expect.any(String));
      expect(r.text.length).toBeGreaterThan(0);
      expect(r.simulated).toBe(true);
    }
    // invalid: direct UPDATE and DELETE are refused, the text is unchanged
    await expect(ctx.ds.query(`UPDATE consent_texts SET text = 'tampered' WHERE version = 'v3.2'`)).rejects.toThrow();
    await expect(ctx.ds.query(`DELETE FROM consent_texts WHERE version = 'v3.2'`)).rejects.toThrow();
    const after = await ctx.ds.query(`SELECT type, text FROM consent_texts WHERE version = 'v3.2' ORDER BY type`);
    expect(after).toEqual(rows.map((r: { type: string; text: string }) => ({ type: r.type, text: r.text })).sort((a: { type: string }, b: { type: string }) => (a.type < b.type ? -1 : 1)));
  });

  itDb('AC-S10B-03 the view lists all five consents of a fresh case with their fields', async () => {
    const app = await created(ctx, await newApplicant(ctx));
    const res = await view(ctx, app.id);
    expect(res.status).toBe(200);
    const dto = res.body as Awaited<ReturnType<typeof consentsOf>>;
    expect(dto.consents.map((c) => c.type).sort()).toEqual(['credit_check', 'data_processing', 'data_sharing', 'marketing', 'terms']);
    for (const t of ['credit_check', 'data_processing', 'terms']) {
      const c = dto.consents.find((x) => x.type === t)!;
      const f1 = app.consents.find((x) => x.type === t)!;
      expect(c.status).toBe('active');
      expect(c.termsVersion).toBe('v3.2');
      expect(c.text).toEqual(expect.any(String));
      expect(c.channel).toBe('staff');
      expect(Date.parse(c.changedAt as string)).toBe(Date.parse(f1.grantedAt));
      expect(c.trail).toHaveLength(1);
      expect(c.trail[0]).toMatchObject({ action: 'granted', termsVersion: 'v3.2', channel: 'staff' });
      expect(c.trail[0].at).toEqual(expect.any(String));
    }
    const by = Object.fromEntries(dto.consents.map((c) => [c.type, c]));
    expect(by.credit_check.revocable && by.data_processing.revocable && by.marketing.revocable && by.data_sharing.revocable).toBe(true);
    expect(by.terms.revocable).toBe(false);
    expect(by.credit_check.availableAction).toBe('revoke');
    expect(by.terms.availableAction).toBeNull();
    for (const t of ['marketing', 'data_sharing']) {
      expect(by[t].status).toBe('not_given');
      expect(by[t].availableAction).toBe('grant');
    }
  });

  itDb('AC-S10B-04 the view follows case visibility: allowed roles read, others get 403, unknown or malformed ids 404', async () => {
    const auto = (await created(ctx, await newApplicant(ctx))).id;
    // loan officer sees all; every other role is refused on an Auto-approved case
    expect((await view(ctx, auto, 'paolo')).status).toBe(200);
    for (const u of ['rina', 'marco', 'ella', 'diane', 'demo'] as const) {
      const res = await view(ctx, auto, u);
      expect([u, res.status]).toEqual([u, 403]);
    }
    // approver sees a Recommended case; loan ops and supervisor an Offer accepted case; compliance its escalated case
    const recommended = await fixture(ctx, 'Recommended');
    expect((await view(ctx, recommended, 'rina')).status).toBe(200);
    const accepted = await fixture(ctx, 'Offer accepted');
    for (const u of ['marco', 'ella'] as const) expect((await view(ctx, accepted, u)).status).toBe(200);
    const esc = await escalated(ctx);
    expect((await view(ctx, esc, 'diane')).status).toBe(200);
    // the demo operator opens nothing
    for (const id of [recommended, accepted, esc]) expect((await view(ctx, id, 'demo')).status).toBe(403);
    // compliance cannot open a non-escalated case
    expect((await view(ctx, accepted, 'diane')).status).toBe(403);
    expect((await call(ctx, 'get', `/applications/${auto}/consents`)).status).toBe(401);
    expect((await view(ctx, randomUUID())).status).toBe(404);
    expect((await view(ctx, 'not-a-valid-id')).status).toBe(404);
  });

  itDb('AC-S10B-05 every response states the actions a revoked credit check or data processing consent blocks', async () => {
    const app = (await created(ctx, await newApplicant(ctx))).id;
    const none = await consentsOf(ctx, app);
    expect(none.blocks).toEqual([]);
    // an optional consent revoked blocks nothing
    expect(ok((await grant(ctx, app, 'marketing')).status)).toBe(true);
    expect(ok((await revoke(ctx, app, 'marketing')).status)).toBe(true);
    expect((await consentsOf(ctx, app)).blocks).toEqual([]);
    expect(ok((await revoke(ctx, app, 'credit_check')).status)).toBe(true);
    const blocked = await consentsOf(ctx, app);
    expect([...blocked.blocks].sort()).toEqual(['accept_offer', 'approve_booking', 'approve_referral', 'prepare_booking', 'recommend', 'retry_booking']);
    expect(blocked.blockedBy).toEqual(['credit_check']);
    expect(ok((await grant(ctx, app, 'credit_check')).status)).toBe(true);
    expect((await consentsOf(ctx, app)).blocks).toEqual([]);
  });

  itDb('AC-S10B-06 F1 consents show as granted at their F1 time, version and channel and are untouched by grant and revoke', async () => {
    const app: ApplicationDto = await created(ctx, await newApplicant(ctx));
    const rowsBefore = await ctx.ds.query(`SELECT type, granted_at, terms_version, channel FROM application_consents WHERE application_id = $1 ORDER BY type`, [app.id]);
    expect(rowsBefore).toHaveLength(3);
    const dto = await consentsOf(ctx, app.id);
    for (const f1 of app.consents) {
      const c = dto.consents.find((x) => x.type === f1.type)!;
      expect(c).toMatchObject({ status: 'active', termsVersion: f1.termsVersion, channel: f1.channel });
      expect(Date.parse(c.changedAt as string)).toBe(Date.parse(f1.grantedAt));
    }
    expect(dto.consents.find((c) => c.type === 'marketing')!.status).toBe('not_given');
    expect(dto.consents.find((c) => c.type === 'data_sharing')!.status).toBe('not_given');
    // change things, then compare the F1 rows and the application response with the originals
    expect(ok((await grant(ctx, app.id, 'marketing')).status)).toBe(true);
    expect(ok((await revoke(ctx, app.id, 'data_processing')).status)).toBe(true);
    expect(ok((await grant(ctx, app.id, 'data_processing')).status)).toBe(true);
    const rowsAfter = await ctx.ds.query(`SELECT type, granted_at, terms_version, channel FROM application_consents WHERE application_id = $1 ORDER BY type`, [app.id]);
    expect(rowsAfter).toEqual(rowsBefore);
    const read = (await call(ctx, 'get', `/applications/${app.id}`, ctx.tokens.paolo)).body as ApplicationDto;
    expect(read.consents).toEqual(app.consents);
  });
});
