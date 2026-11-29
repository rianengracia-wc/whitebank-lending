import { SEED_IDS, insertTestPersonas, testing } from '@whitebank/base';
import type { ApproverDto, RuleSetChangeLogDto, RuleSetVersionDto } from '@whitebank/core';
import { signIn } from '../../test-utils';
import { Ctx, PROBLEM, boot, call, created, itDb, newApplicant, shutdown } from '../f2/f2-support';

const V1 = SEED_IDS.ruleSetV1;
const V2 = SEED_IDS.ruleSetV2;
const DAY = 24 * 3600 * 1000;
const inFuture = (ms: number) => new Date(Date.now() + ms).toISOString();
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

describe('S9a acceptance: effective dates, change log and approvers', () => {
  let ctx: Ctx;
  let celia: string;
  let leo: string;
  const others: Record<string, string> = {};

  beforeAll(async () => {
    if (!process.env.DATABASE_URL) return;
    ctx = await boot();
    celia = await signIn(ctx.app, 'celia');
    leo = await signIn(ctx.app, 'leo');
    for (const u of ['paolo', 'rina', 'marco', 'ella', 'diane', 'demo'] as const) others[u] = await signIn(ctx.app, u);
  });
  afterAll(() => shutdown(ctx));
  beforeEach(async () => {
    if (!ctx) return;
    await testing.resetAndSeed(ctx.ds);
    await insertTestPersonas(ctx.ds);
  });

  const draft = (body: unknown = {}, token = celia) => call(ctx, 'post', '/rulesets', token, body);
  const act = (id: string, verb: 'submit' | 'approve' | 'reject' | 'rollback', token: string, body?: unknown) => call(ctx, 'post', `/rulesets/${id}/${verb}`, token, body);
  const versions = async () => (await call(ctx, 'get', '/rulesets', celia)).body as RuleSetVersionDto[];
  const version = async (v: string) => (await versions()).find((x) => x.version === v) as RuleSetVersionDto;
  const count = async () => (await ctx.ds.query(`SELECT count(*)::int AS n FROM ruleset_versions`))[0].n as number;
  const LOW_AUTO = { bands: { approveMin: 700, referMin: 600, maxAutoAmount: '100000.00' } };
  /** Celia drafts with an optional date, submits; Leo approves. */
  async function publish(body: Record<string, unknown> = {}, approver = leo) {
    const d = await draft(body);
    expect(d.status).toBe(201);
    expect((await act(d.body.id, 'submit', celia)).status).toBe(200);
    return { id: d.body.id as string, approval: await act(d.body.id, 'approve', approver) };
  }

  itDb('AC-S9A-21 a maker sets, changes and clears the effective date', async () => {
    const when = inFuture(7 * DAY);
    const d = await draft({ effectiveFrom: when });
    expect(d.status).toBe(201);
    expect(d.body.effectiveFrom).toBe(when);
    const later = inFuture(9 * DAY);
    expect((await call(ctx, 'put', `/rulesets/${d.body.id}`, celia, { effectiveFrom: later })).body.effectiveFrom).toBe(later);
    expect((await call(ctx, 'put', `/rulesets/${d.body.id}`, celia, { effectiveFrom: null })).body.effectiveFrom).toBeNull();
    expect((await call(ctx, 'put', `/rulesets/${d.body.id}`, celia, LOW_AUTO)).body.effectiveFrom).toBeNull(); // left alone when the body has none
    expect((await draft()).body.effectiveFrom).toBeNull();
  });

  itDb('AC-S9A-21 a past, present or malformed date is rejected on create and edit and nothing is stored', async () => {
    const d = (await draft()).body as RuleSetVersionDto;
    const before = await count();
    for (const bad of [inFuture(-DAY), new Date().toISOString(), 'next week', '2027-01-01', 1796000000000, {}]) {
      for (const res of [await draft({ effectiveFrom: bad }), await call(ctx, 'put', `/rulesets/${d.id}`, celia, { effectiveFrom: bad })]) {
        expect(res.status).toBe(422);
        expect(res.headers['content-type']).toMatch(PROBLEM);
        expect(res.body.errors.map((e: { field: string }) => e.field)).toEqual(['effectiveFrom']);
      }
    }
    expect(await count()).toBe(before);
    expect((await call(ctx, 'get', `/rulesets/${d.id}`, celia)).body.effectiveFrom).toBeNull();
  });

  itDb('AC-S9A-22 a scheduled version is not used until its date, nothing is archived at approval, and it is used from its date', async () => {
    const { id, approval } = await publish({ ...LOW_AUTO, effectiveFrom: inFuture(3500) });
    expect(approval.status).toBe(200);
    const at = new Date(approval.body.effectiveFrom as string).getTime();
    // Approved but scheduled: v2 is still in force and still reads Published.
    expect(await version('v3')).toMatchObject({ status: 'published', inForce: false });
    expect(await version('v2')).toMatchObject({ status: 'published', inForce: true });
    const before = await created(ctx, await newApplicant(ctx), { amount: '150000.00' });
    expect([before.ruleSetVersion, before.status]).toEqual(['v2', 'Auto-approved']);
    await sleep(Math.max(0, at - Date.now()) + 250);
    const after = await created(ctx, await newApplicant(ctx), { amount: '150000.00' });
    expect([after.ruleSetVersion, after.status]).toEqual(['v3', 'Referred']);
    expect(await version('v3')).toMatchObject({ status: 'published', inForce: true });
    expect(await version('v2')).toMatchObject({ status: 'archived', inForce: false });
    expect(((await call(ctx, 'get', `/applications/${before.id}`, others.paolo)).body as { ruleSetVersion: string }).ruleSetVersion).toBe('v2');
    expect((await call(ctx, 'get', `/rulesets/${id}`, leo)).body.status).toBe('published');
  }, 30000);

  itDb('AC-S9A-23 a date that does not follow the latest approved version is refused, and nothing changes', async () => {
    expect((await publish({ effectiveFrom: inFuture(7 * DAY) })).approval.status).toBe(200); // v3, scheduled next week
    const sooner = (await draft({ effectiveFrom: inFuture(2 * DAY) })).body as RuleSetVersionDto; // v4 follows v3
    expect(sooner.basedOnVersion).toBe('v3');
    await act(sooner.id, 'submit', celia);
    const refused = await act(sooner.id, 'approve', leo);
    expect(refused.status).toBe(409);
    expect(refused.body.detail).toMatch(/at or before v3/);
    const asap = (await draft()).body as RuleSetVersionDto; // no date: would take effect now, before v3
    await act(asap.id, 'submit', celia);
    expect((await act(asap.id, 'approve', leo)).status).toBe(409);
    expect((await versions()).filter((v) => v.status === 'in_review').map((v) => v.version)).toEqual(['v5', 'v4']);
    expect(await version('v2')).toMatchObject({ inForce: true });
  });

  itDb('AC-S9A-23 a requested date that has passed by approval becomes the approval time', async () => {
    const requested = inFuture(1200);
    const d = (await draft({ effectiveFrom: requested })).body as RuleSetVersionDto;
    await act(d.id, 'submit', celia);
    await sleep(1500);
    const res = await act(d.id, 'approve', leo);
    expect(res.status).toBe(200);
    expect(Date.parse(res.body.effectiveFrom)).toBeGreaterThan(Date.parse(requested));
    expect(Date.parse(res.body.effectiveFrom)).toBeLessThanOrEqual(Date.now());
    expect(res.body.inForce).toBe(true);
    const log = (await call(ctx, 'get', '/rulesets/change-log', leo)).body as RuleSetChangeLogDto[];
    expect(log.at(-1)).toMatchObject({ action: 'publish', note: expect.stringMatching(/requested date had passed/) });
  });

  itDb('AC-S9A-24 a version is read with its date and state, and rollback to the in-force or a scheduled version is 409', async () => {
    await publish({ effectiveFrom: inFuture(7 * DAY) });
    const list = await versions();
    const byVersion = Object.fromEntries(list.map((v) => [v.version, v]));
    expect(byVersion.v3).toMatchObject({ status: 'published', inForce: false });
    expect(Date.parse(byVersion.v3.effectiveFrom as string)).toBeGreaterThan(Date.now() + 6 * DAY);
    expect(byVersion.v2).toMatchObject({ status: 'published', inForce: true });
    expect(byVersion.v2.effectiveFrom).not.toBeNull();
    expect(byVersion.v1).toMatchObject({ status: 'archived', inForce: false });
    expect((await act(V2, 'rollback', celia)).status).toBe(409); // in force
    expect((await act(byVersion.v3.id, 'rollback', celia)).status).toBe(409); // scheduled
    const ok = await act(V1, 'rollback', celia);
    expect(ok.status).toBe(201);
    expect(ok.body).toMatchObject({ status: 'draft', basedOnVersion: 'v3' }); // a draft follows the latest approved version
  });

  itDb('AC-S9A-26 the change log is read in order with actor, version, time and note', async () => {
    const { approval } = await publish({ effectiveFrom: inFuture(2 * DAY) });
    expect(approval.status).toBe(200);
    const log = (await call(ctx, 'get', '/rulesets/change-log', leo)).body as RuleSetChangeLogDto[];
    expect(log.map((l) => [l.version, l.action, l.actorName])).toEqual([
      ['v3', 'draft', 'Celia Ortiz'],
      ['v3', 'submit', 'Celia Ortiz'],
      ['v3', 'publish', 'Leo Santiago'],
    ]);
    expect(log.every((l) => typeof l.at === 'string' && !Number.isNaN(Date.parse(l.at)))).toBe(true);
    expect(log[2].note).toMatch(/^Takes effect /);
    for (const [user, token] of Object.entries(others)) expect([user, (await call(ctx, 'get', '/rulesets/change-log', token)).status]).toEqual([user, 403]);
  });

  itDb('AC-S9A-27 the approvers are read by name by the rule-set roles only', async () => {
    for (const token of [celia, leo]) {
      const res = await call(ctx, 'get', '/rulesets/approvers', token);
      expect(res.status).toBe(200);
      expect(res.body as ApproverDto[]).toEqual(
        expect.arrayContaining([
          { id: SEED_IDS.rina, name: 'Rina Aquino' },
          { id: SEED_IDS.carlos, name: 'Carlos Mendoza' },
        ]),
      );
      expect((res.body as ApproverDto[]).map((a) => a.id)).not.toContain(SEED_IDS.paolo);
      expect(JSON.stringify(res.body)).not.toMatch(/password|hash/i);
    }
    expect((await call(ctx, 'get', '/rulesets/approvers')).status).toBe(401);
    for (const [user, token] of Object.entries(others)) expect([user, (await call(ctx, 'get', '/rulesets/approvers', token)).status]).toEqual([user, 403]);
  });

  itDb('AC-S9A-19 the seeded rule sets publish nothing new: only v2 is in force and no version is scheduled', async () => {
    const list = await versions();
    expect(list.map((v) => [v.version, v.status, v.inForce])).toEqual(
      expect.arrayContaining([
        ['v1', 'archived', false],
        ['v2', 'published', true],
      ]),
    );
    expect(list).toHaveLength(2);
    expect(V1).not.toBe(V2);
  });
});
