/**
 * S2b independent acceptance: offer validity and expiry.
 * Covers: AC-S2B-13 to AC-S2B-19.
 */
import { RULESET_V2, SEED_IDS, TENANT_ID } from '@whitebank/base';
import {
  DAY_MS, MutableClock, NO_LOAN, S3Ctx, acceptedMaria, boot2b, bootWithClock, call, caseDto, created, entries, expectReadable409, failedBooking, fixture, historyCount,
  historyOf, idsIn, itDb, joelReferred, lapsed, lapsedOffer, loanRecords, newApplicant, readCase, recBody, recommend, rowsOf, setOfferExpiry, shutdown, statusOf, bookedCase,
} from './s2b-independent-support';

const iso = (ms: number) => new Date(ms).toISOString();

describe('S2b independent acceptance: offer expiry', () => {
  let ctx: S3Ctx;
  beforeAll(async () => {
    if (process.env.DATABASE_URL) ctx = await boot2b();
  });
  afterAll(() => shutdown(ctx));

  const expiresAt = (dto: { offer: { expiresAt: string | null } | null }) => Date.parse(dto.offer?.expiresAt as string);

  itDb('AC-S2B-13 the seeded rule set carries 7 days and an auto-approved offer expires 7 days after the decision', async () => {
    const cfg = (await ctx.ds.query(`SELECT config FROM ruleset_versions WHERE id = $1`, [SEED_IDS.ruleSetV2]))[0].config;
    expect(cfg.offerValidityDays).toBe(7);
    const before = Date.now();
    const app = await created(ctx, await newApplicant(ctx));
    const after = Date.now();
    expect(app.status).toBe('Auto-approved');
    const dto = await caseDto(ctx, app.id);
    expect(typeof dto.offer?.expiresAt).toBe('string');
    expect(expiresAt(dto)).toBeGreaterThanOrEqual(before + 7 * DAY_MS - 2000);
    expect(expiresAt(dto)).toBeLessThanOrEqual(after + 7 * DAY_MS + 2000);
    // the decision happened at or after the history's first entries: expiry minus 7 days is not before the submission
    expect(expiresAt(dto) - 7 * DAY_MS).toBeGreaterThanOrEqual(Date.parse(dto.createdAt) - 2000);
  });

  itDb('AC-S2B-13 an approved counter-offer expires 7 days after the approval, and a Referred case shows no expiry', async () => {
    const joel = await joelReferred(ctx);
    expect(joel.status).toBe('Referred');
    expect((await caseDto(ctx, joel.id)).offer).toBeNull();
    expect((await recommend(ctx, joel.id, recBody())).status).toBeLessThan(300);
    expect((await caseDto(ctx, joel.id)).offer).toBeNull(); // Recommended: still no offer
    await new Promise((r) => setTimeout(r, 1200)); // so that approval time and referral time differ visibly
    const before = Date.now();
    const res = await call(ctx, 'post', `/applications/${joel.id}/approval`, ctx.tokens.rina, {});
    expect(res.status).toBeLessThan(300);
    const after = Date.now();
    const dto = await caseDto(ctx, joel.id);
    expect(dto.status).toBe('Approved');
    expect(expiresAt(dto)).toBeGreaterThanOrEqual(before + 7 * DAY_MS - 1000);
    expect(expiresAt(dto)).toBeLessThanOrEqual(after + 7 * DAY_MS + 1000);
    expect(expiresAt(dto)).toBeGreaterThan(Date.parse(joel.createdAt) + 7 * DAY_MS + 1000);
  });

  itDb('AC-S2B-15 accepting an expired offer is 409 saying it has expired, and the case is Expired', async () => {
    for (const status of ['Auto-approved', 'Approved'] as const) {
      const id = await lapsedOffer(ctx, status);
      const res = await call(ctx, 'post', `/applications/${id}/accept-offer`, ctx.tokens.paolo);
      expect([status, res.status]).toEqual([status, 409]);
      expect(res.body.detail).toMatch(/expired/i);
      expect(await statusOf(ctx, id)).toBe('Expired');
      expect((await caseDto(ctx, id)).offerAcceptedAt).toBeNull();
    }
  });

  itDb('AC-S2B-15 an offer that has not expired can still be accepted (control)', async () => {
    const id = await fixture(ctx, 'Auto-approved');
    await setOfferExpiry(ctx, id, new Date(Date.now() + DAY_MS));
    expect((await call(ctx, 'post', `/applications/${id}/accept-offer`, ctx.tokens.paolo)).status).toBeLessThan(300);
    expect(await statusOf(ctx, id)).toBe('Offer accepted');
  });

  itDb('AC-S2B-16 an expired offer cannot be prepared or approved for booking and no loan, schedule or disbursement exists', async () => {
    for (const status of ['Approved', 'Auto-approved'] as const) {
      const id = await lapsedOffer(ctx, status);
      const prep = await call(ctx, 'post', `/applications/${id}/booking`, ctx.tokens.marco);
      expect([status, 'prepare', prep.status]).toEqual([status, 'prepare', 409]);
      const appr = await call(ctx, 'post', `/applications/${id}/booking/approve`, ctx.tokens.ella, undefined, { 'Idempotency-Key': `k-${id}` });
      expect([status, 'approve', appr.status]).toEqual([status, 'approve', 409]);
      expect(await loanRecords(ctx, id)).toEqual(NO_LOAN);
      expect(await statusOf(ctx, id)).toBe('Expired');
    }
  });

  itDb('AC-S2B-17 reading the case shows it as Expired, never as an open offer', async () => {
    const id = await lapsedOffer(ctx);
    const res = await readCase(ctx, id);
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('Expired');
    expect(res.body.closure).toMatchObject({ kind: 'Expired', byName: null });
  });

  itDb('AC-S2B-17 reading the case list shows it as Expired', async () => {
    const id = await lapsedOffer(ctx, 'Approved');
    const rows = rowsOf((await call(ctx, 'get', '/applications', ctx.tokens.paolo)).body);
    expect(rows.find((r) => (r.id ?? r.applicationId) === id)?.status).toBe('Expired');
  });

  itDb('AC-S2B-17 reading a queue applies the expiry and the expired case is not in it', async () => {
    const id = await lapsedOffer(ctx);
    for (const [path, user] of [['/queues/referral', 'paolo'], ['/queues/approval', 'rina'], ['/queues/booking-failed', 'marco']] as const) {
      const res = await call(ctx, 'get', path, ctx.tokens[user]);
      expect(res.status).toBe(200);
      expect(idsIn(res.body)).not.toContain(id);
    }
    expect(await statusOf(ctx, id)).toBe('Expired');
  });

  itDb('AC-S2B-17 an unexpired offer reads as an open offer (control)', async () => {
    const id = await fixture(ctx, 'Auto-approved');
    await setOfferExpiry(ctx, id, new Date(Date.now() + DAY_MS));
    expect((await readCase(ctx, id)).body.status).toBe('Auto-approved');
  });

  itDb('AC-S2B-18 expiry writes one system entry with the status change, the expiry time and the validity, however often it is read', async () => {
    const id = await lapsedOffer(ctx);
    const expiry = Date.now() - 60 * 60 * 1000;
    await setOfferExpiry(ctx, id, new Date(expiry));
    await Promise.all([readCase(ctx, id), readCase(ctx, id), call(ctx, 'get', '/applications', ctx.tokens.paolo), historyOf(ctx, id), call(ctx, 'get', '/queues/referral', ctx.tokens.paolo)]);
    await readCase(ctx, id);
    await call(ctx, 'get', '/applications', ctx.tokens.paolo);
    const h = await historyOf(ctx, id);
    const e = entries(h, 'Offer expired');
    expect(e).toHaveLength(1);
    expect(e[0]).toMatchObject({ actorType: 'system', fromStatus: 'Auto-approved', toStatus: 'Expired', simulated: false });
    expect(e[0].note).toMatchObject({ validityDays: 7 });
    const expiredAt = Date.parse(String((e[0].note as { expiredAt: string }).expiredAt));
    expect(Number.isNaN(expiredAt)).toBe(false);
    expect(expiredAt).toBeGreaterThanOrEqual(expiry - 1000); // either the offer's expiry or the moment of the sweep
    expect(expiredAt).toBeLessThanOrEqual(Date.now() + 1000);
    const count = await historyCount(ctx, id);
    await readCase(ctx, id);
    expect(await historyCount(ctx, id)).toBe(count);
  });

  itDb('AC-S2B-19 accepted offers and cases without an offer do not expire even when old', async () => {
    const accepted = await fixture(ctx, 'Offer accepted');
    const pending = await fixture(ctx, 'Pending booking approval');
    const failed = await failedBooking(ctx);
    const booked = await bookedCase(ctx);
    const referred = await fixture(ctx, 'Referred');
    const recommended = await fixture(ctx, 'Recommended');
    const escalatedCase = await fixture(ctx, 'Escalated');
    const expected: [string, string][] = [
      [accepted, 'Offer accepted'], [pending, 'Pending booking approval'], [failed, 'Booking failed'], [booked, 'Booked'],
      [referred, 'Referred'], [recommended, 'Recommended'], [escalatedCase, 'Escalated'],
    ];
    for (const [id] of expected) await setOfferExpiry(ctx, id, lapsed(30 * DAY_MS));
    const histories = new Map<string, number>();
    for (const [id] of expected) histories.set(id, await historyCount(ctx, id));
    await call(ctx, 'get', '/applications', ctx.tokens.paolo);
    await call(ctx, 'get', '/queues/referral', ctx.tokens.paolo);
    await call(ctx, 'get', '/queues/booking-failed', ctx.tokens.marco);
    for (const [id, status] of expected) {
      expect([status, (await readCase(ctx, id)).body.status]).toEqual([status, status]);
      expect([status, await statusOf(ctx, id)]).toEqual([status, status]);
      expect(await historyCount(ctx, id)).toBe(histories.get(id));
    }
  });

  itDb('AC-S2B-19 an accepted offer can still be booked after its original expiry time passed', async () => {
    const id = await acceptedMaria(ctx);
    await setOfferExpiry(ctx, id, lapsed());
    expect((await call(ctx, 'post', `/applications/${id}/booking`, ctx.tokens.marco)).status).toBeLessThan(300);
    expect(await statusOf(ctx, id)).toBe('Pending booking approval');
  });

  // Kept last: these add rule-set versions that stay in force for the rest of the database.
  itDb('AC-S2B-14 the validity is pinned with the rule set; a rule set without the setting gives 7 days; a newer number applies to later applications', async () => {
    const joel = await joelReferred(ctx); // pinned to v2 (7 days)
    expect((await recommend(ctx, joel.id, recBody())).status).toBeLessThan(300);

    const { offerValidityDays: _dropped, ...withoutSetting } = RULESET_V2 as typeof RULESET_V2 & { offerValidityDays?: number };
    void _dropped;
    const add = (version: string, config: object, secondsAgo: number) =>
      // s9a: intake pins the Published version in force, so these are Published with an effective time just before now (v7b the later).
      ctx.ds.query(`INSERT INTO ruleset_versions (tenant_id, product_id, version, config, status, published_at, effective_from, created_at) VALUES ($1,$2,$3,$4,'published', now(), now() - ($5 || ' seconds')::interval, now())`, [
        TENANT_ID, SEED_IDS.product, version, JSON.stringify(config), String(secondsAgo),
      ]);
    await add('v7a', { ...withoutSetting, version: 'v7a' }, 2);
    await add('v7b', { ...withoutSetting, version: 'v7b', offerValidityDays: 3 }, 1);

    // the older application keeps 7 days although a newer rule set says 3
    const before = Date.now();
    expect((await call(ctx, 'post', `/applications/${joel.id}/approval`, ctx.tokens.rina, {})).status).toBeLessThan(300);
    const after = Date.now();
    const pinned = await caseDto(ctx, joel.id);
    expect(pinned.ruleSetVersion).toBe('v2');
    expect(expiresAt(pinned)).toBeGreaterThanOrEqual(before + 7 * DAY_MS - 1000);
    expect(expiresAt(pinned)).toBeLessThanOrEqual(after + 7 * DAY_MS + 1000);

    // a new application pins the newest rule set and gets 3 days
    const b2 = Date.now();
    const fresh = await created(ctx, await newApplicant(ctx));
    const a2 = Date.now();
    const freshDto = await caseDto(ctx, fresh.id);
    expect(freshDto.ruleSetVersion).toBe('v7b');
    expect(expiresAt(freshDto)).toBeGreaterThanOrEqual(b2 + 3 * DAY_MS - 2000);
    expect(expiresAt(freshDto)).toBeLessThanOrEqual(a2 + 3 * DAY_MS + 2000);

    // an application pinned to the rule set without the setting gets 7 days
    const noSetting = await fixture(ctx, 'Referred', { ruleSetId: (await ctx.ds.query(`SELECT id FROM ruleset_versions WHERE version = 'v7a'`))[0].id });
    expect(noSetting).toBeTruthy();
    const rec = await recommend(ctx, noSetting, recBody());
    expect(rec.status).toBeLessThan(300);
    const b3 = Date.now();
    expect((await call(ctx, 'post', `/applications/${noSetting}/approval`, ctx.tokens.rina, {})).status).toBeLessThan(300);
    const a3 = Date.now();
    const dto3 = await caseDto(ctx, noSetting);
    expect(dto3.ruleSetVersion).toBe('v7a');
    expect(expiresAt(dto3)).toBeGreaterThanOrEqual(b3 + 7 * DAY_MS - 1000);
    expect(expiresAt(dto3)).toBeLessThanOrEqual(a3 + 7 * DAY_MS + 1000);
    expect(iso(expiresAt(dto3))).toBe(dto3.offer?.expiresAt);
  });
});

describe('S2b independent acceptance: the expiry boundary', () => {
  const T = new Date('2030-06-15T12:00:00.000Z');
  const clock: MutableClock = { now: new Date(T.getTime() - DAY_MS) };
  let ctx: S3Ctx;
  beforeAll(async () => {
    if (process.env.DATABASE_URL) ctx = await bootWithClock(clock);
  });
  afterAll(() => shutdown(ctx));

  const approvedAt = async () => {
    const id = await fixture(ctx, 'Approved');
    await setOfferExpiry(ctx, id, T);
    return id;
  };

  itDb('AC-S2B-15 accepting one millisecond before the expiry works', async () => {
    const id = await approvedAt();
    clock.now = new Date(T.getTime() - 1);
    const res = await call(ctx, 'post', `/applications/${id}/accept-offer`, ctx.tokens.paolo);
    expect(res.status).toBeLessThan(300);
    expect(await statusOf(ctx, id)).toBe('Offer accepted');
  });

  itDb('AC-S2B-15 accepting at the expiry instant is 409, the offer has expired and the case is Expired', async () => {
    const id = await approvedAt();
    clock.now = new Date(T.getTime());
    const res = await call(ctx, 'post', `/applications/${id}/accept-offer`, ctx.tokens.paolo);
    expectReadable409(res);
    expect(res.body.detail).toMatch(/expired/i);
    expect(await statusOf(ctx, id)).toBe('Expired');
  });

  itDb('AC-S2B-15 one millisecond after the expiry is 409 as well', async () => {
    const id = await approvedAt();
    clock.now = new Date(T.getTime() + 1);
    expect((await call(ctx, 'post', `/applications/${id}/accept-offer`, ctx.tokens.paolo)).status).toBe(409);
    expect(await statusOf(ctx, id)).toBe('Expired');
  });

  itDb('AC-S2B-17 a read one millisecond before the expiry still shows the open offer, a read at the expiry shows Expired', async () => {
    const id = await approvedAt();
    clock.now = new Date(T.getTime() - 1);
    expect((await readCase(ctx, id)).body.status).toBe('Approved');
    expect(entries(await historyOf(ctx, id), 'Offer expired')).toHaveLength(0);
    clock.now = new Date(T.getTime());
    expect((await readCase(ctx, id)).body.status).toBe('Expired');
    expect(entries(await historyOf(ctx, id), 'Offer expired')).toHaveLength(1);
  });
});
