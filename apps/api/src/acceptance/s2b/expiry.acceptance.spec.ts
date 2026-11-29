import type { ApplicationDto } from '@whitebank/core';
import { S2bCtx, approveCase, boot2b, call, createApplication, fixture, freshApplicant, historyOf, itDb, joelReferred, recBody, recommend, rowCount, setExpiry, setStatus, statusNow } from './s2b-support';

const DAY = 86_400_000;
const near = (iso: string | null | undefined, expected: number, slackMs = 60_000) => {
  expect(iso).toEqual(expect.any(String));
  expect(Math.abs(new Date(iso as string).getTime() - expected)).toBeLessThan(slackMs);
};

describe('S2b offer validity and expiry (AC-S2B-13 to 19)', () => {
  let ctx: S2bCtx;
  beforeAll(async () => {
    if (process.env.DATABASE_URL) ctx = await boot2b();
  });
  afterAll(async () => {
    await ctx?.app?.close();
    if (ctx?.ds?.isInitialized) await ctx.ds.destroy();
  });
  afterEach(() => {
    if (ctx) ctx.clock.at = null;
  });

  const get = async (id: string, user: 'paolo' | 'rina' = 'paolo') => (await call(ctx, 'get', `/applications/${id}`, ctx.tokens[user])).body as ApplicationDto;
  const accept = (id: string) => call(ctx, 'post', `/applications/${id}/accept-offer`, ctx.tokens.paolo);

  itDb('AC-S2B-13 an auto-approved offer shows its expiry, seven days after the decision; a referral shows none', async () => {
    const maria = (await createApplication(ctx, await freshApplicant(ctx))).body as ApplicationDto;
    expect(maria.status).toBe('Auto-approved');
    near(maria.offer?.expiresAt, Date.now() + 7 * DAY);
    const joel = await joelReferred(ctx);
    expect(joel.status).toBe('Referred');
    expect(joel.offer).toBeNull();
  });

  itDb('AC-S2B-13 an approved counter-offer expires seven days after the approval, not after the referral', async () => {
    const joel = await joelReferred(ctx);
    expect((await recommend(ctx, joel.id, recBody())).status).toBe(201);
    expect((await approveCase(ctx, joel.id)).status).toBe(200);
    const approved = await get(joel.id);
    expect(approved.status).toBe('Approved');
    near(approved.offer?.expiresAt, Date.now() + 7 * DAY);
  });

  itDb('AC-S2B-14 the validity is pinned with the rule-set version; a rule set without it gives 7 days', async () => {
    const pinnedV2 = await fixture(ctx, 'Recommended');
    const none = await ctx.ds.query(
      `INSERT INTO ruleset_versions (id, tenant_id, product_id, version, config, created_at)
       SELECT gen_random_uuid(), tenant_id, product_id, 'v2-none', config - 'offerValidityDays', now() - interval '1 day' FROM ruleset_versions WHERE version = 'v2' RETURNING id`,
    );
    const noSetting = await fixture(ctx, 'Recommended', { ruleSetId: none[0].id });
    await ctx.ds.query(
      `INSERT INTO ruleset_versions (id, tenant_id, product_id, version, config, status, published_at, effective_from, created_at)
       SELECT gen_random_uuid(), tenant_id, product_id, 'v3', config || '{"offerValidityDays": 3}'::jsonb, 'published', now(), now(), now() FROM ruleset_versions WHERE version = 'v2'`,
    );
    for (const id of [pinnedV2, noSetting]) {
      // The pinned v2 is approved after v3 exists; the rule set without the setting carries the authority limit through its copy of v2.
      expect((await approveCase(ctx, id)).status).toBe(200);
      near((await get(id)).offer?.expiresAt, Date.now() + 7 * DAY);
    }
    const fresh = (await createApplication(ctx, await freshApplicant(ctx))).body as ApplicationDto;
    near(fresh.offer?.expiresAt, Date.now() + 3 * DAY);
  });

  itDb('AC-S2B-15 an expired offer cannot be accepted, and the case becomes Expired', async () => {
    const id = await fixture(ctx, 'Auto-approved');
    await setExpiry(ctx, id, new Date(Date.now() - 1000));
    const res = await accept(id);
    expect(res.status).toBe(409);
    expect(JSON.stringify(res.body)).toMatch(/expired/i);
    expect(await statusNow(ctx, id)).toBe('Expired');
  });

  itDb('AC-S2B-15 one millisecond before the expiry the offer can still be accepted, at the expiry it cannot', async () => {
    const t = new Date(Date.now() + 3_600_000);
    const early = await fixture(ctx, 'Approved');
    const exact = await fixture(ctx, 'Auto-approved');
    await setExpiry(ctx, early, t);
    await setExpiry(ctx, exact, t);
    ctx.clock.at = new Date(t.getTime() - 1);
    expect((await accept(early)).body).toMatchObject({ status: 'Offer accepted' });
    ctx.clock.at = t;
    expect((await accept(exact)).status).toBe(409);
    expect(await statusNow(ctx, exact)).toBe('Expired');
  });

  itDb('AC-S2B-16 an expired offer cannot be booked: nothing is prepared or approved and no loan exists', async () => {
    const id = await fixture(ctx, 'Approved');
    await setExpiry(ctx, id, new Date(Date.now() - 1000));
    expect((await call(ctx, 'post', `/applications/${id}/booking`, ctx.tokens.marco)).status).toBe(409);
    expect((await call(ctx, 'post', `/applications/${id}/booking/approve`, ctx.tokens.ella, undefined, { 'Idempotency-Key': 'k-expired' })).status).toBe(409);
    expect(await statusNow(ctx, id)).toBe('Expired');
    expect(await rowCount(ctx, 'sim_loan_accounts', id)).toBe(0);
    expect(await rowCount(ctx, 'sim_disbursements', id)).toBe(0);
    expect(await rowCount(ctx, 'booking_requests', id)).toBe(0);
  });

  itDb('AC-S2B-17 reading the case, the list or a queue shows Expired, never an open offer', async () => {
    const auto = await fixture(ctx, 'Auto-approved');
    const approved = await fixture(ctx, 'Approved');
    const listed = await fixture(ctx, 'Auto-approved');
    expect(((await call(ctx, 'get', '/queues/approval', ctx.tokens.rina)).body as { applicationId?: string; id?: string }[]).map((r) => r.applicationId ?? r.id)).toContain(approved);
    for (const id of [auto, approved, listed]) await setExpiry(ctx, id, new Date(Date.now() - 1000));
    const queue = ((await call(ctx, 'get', '/queues/approval', ctx.tokens.rina)).body as { applicationId?: string; id?: string }[]).map((r) => r.applicationId ?? r.id);
    expect(queue).not.toContain(approved);
    const list = (await call(ctx, 'get', '/applications', ctx.tokens.paolo)).body as ApplicationDto[];
    expect(list.find((a) => a.id === listed)?.status).toBe('Expired');
    expect(await get(auto)).toMatchObject({ status: 'Expired', closure: { kind: 'Expired', byName: null, reason: 'Offer validity elapsed' } });
  });

  itDb('AC-S2B-18 one system history entry per expired case, however often and however concurrently it is read', async () => {
    const a = await fixture(ctx, 'Auto-approved');
    const b = await fixture(ctx, 'Approved');
    for (const id of [a, b]) await setExpiry(ctx, id, new Date(Date.now() - 1000));
    await Promise.all(Array.from({ length: 6 }, () => call(ctx, 'get', '/applications', ctx.tokens.paolo)));
    for (const id of [a, b]) await get(id);
    for (const [id, from] of [[a, 'Auto-approved'], [b, 'Approved']] as const) {
      const entries = (await historyOf(ctx, id)).filter((h) => h.action === 'Offer expired');
      expect(entries).toHaveLength(1);
      expect(entries[0]).toMatchObject({ actorType: 'system', actorName: 'system', simulated: false, fromStatus: from, toStatus: 'Expired', note: { validityDays: 7, expiredAt: expect.any(String) } });
    }
  });

  itDb('AC-S2B-19 accepted offers and cases without an offer do not expire', async () => {
    const statuses = ['Offer accepted', 'Pending booking approval', 'Booking failed', 'Referred', 'Recommended', 'Escalated'] as const;
    const ids: Record<string, string> = {};
    for (const s of statuses) ids[s] = await fixture(ctx, s);
    ids.Booked = await fixture(ctx, 'Auto-approved');
    await setStatus(ctx, ids.Booked, 'Booked');
    for (const id of Object.values(ids)) await setExpiry(ctx, id, new Date(Date.now() - 30 * DAY));
    await call(ctx, 'get', '/applications', ctx.tokens.paolo);
    for (const [s, id] of Object.entries(ids)) expect({ s, now: await statusNow(ctx, id) }).toEqual({ s, now: s });
  });
});
