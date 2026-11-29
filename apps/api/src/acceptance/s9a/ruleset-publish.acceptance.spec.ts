import { SEED_IDS, TENANT_ID, insertTestPersonas, testing } from '@whitebank/base';
import type { ApplicationDto, DecisionDto, RuleSetChangeLogDto, RuleSetDetailDto, RuleSetVersionDto } from '@whitebank/core';
import { signIn } from '../../test-utils';
import { Ctx, PROBLEM, approveCase, boot, call, created, itDb, joelReferred, newApplicant, personaApplicant, recBody, recommend, shutdown } from '../f2/f2-support';

const V2 = SEED_IDS.ruleSetV2;
const V1 = SEED_IDS.ruleSetV1;
const NOT_A_VERSION = '99999999-9999-4999-8999-999999999999';
const BANDS = { approveMin: 700, referMin: 600, maxAutoAmount: '150000.00' };
const LOW_AUTO = { bands: { ...BANDS, maxAutoAmount: '100000.00' } };

describe('S9a acceptance: rule-set publishing under maker-checker', () => {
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

  const draft = async (body: unknown = {}, token = celia) => call(ctx, 'post', '/rulesets', token, body);
  const act = (id: string, verb: 'submit' | 'approve' | 'reject' | 'rollback', token: string, body?: unknown) => call(ctx, 'post', `/rulesets/${id}/${verb}`, token, body);
  const versions = async () => (await call(ctx, 'get', '/rulesets', celia)).body as RuleSetVersionDto[];
  const statusOfVersion = async (v: string) => (await versions()).find((x) => x.version === v)?.status;
  const count = async () => (await ctx.ds.query(`SELECT count(*)::int AS n FROM ruleset_versions`))[0].n as number;
  /** Celia drafts, submits; Leo publishes. Returns the new version's id. */
  async function publish(body: unknown = {}): Promise<string> {
    const d = await draft(body);
    expect(d.status).toBe(201);
    expect((await act(d.body.id, 'submit', celia)).status).toBe(200);
    expect((await act(d.body.id, 'approve', leo)).status).toBe(200);
    return d.body.id as string;
  }
  const decisionOf = async (id: string) => (await call(ctx, 'get', `/applications/${id}/decision`, others.paolo)).body as DecisionDto;

  itDb('AC-S9A-01 a draft starts from the published version with the next number and the maker recorded', async () => {
    const res = await draft();
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ version: 'v3', status: 'draft', draftedByName: 'Celia Ortiz', basedOnVersion: 'v2', bands: BANDS });
    expect(await statusOfVersion('v2')).toBe('published');
    expect((await draft({}, leo)).body).toMatchObject({ version: 'v4', draftedByName: 'Leo Santiago' });
  });

  itDb('AC-S9A-02 a maker edits bands and limits; forbidden fields and invalid values are rejected and nothing is stored', async () => {
    const d = (await draft()).body as RuleSetVersionDto;
    const ok = await call(ctx, 'put', `/rulesets/${d.id}`, celia, { ...LOW_AUTO, authorityLimits: { [SEED_IDS.rina]: '500000.00' } });
    expect(ok.status).toBe(200);
    expect(ok.body).toMatchObject({ bands: { maxAutoAmount: '100000.00' }, authorityLimits: { [SEED_IDS.rina]: '500000.00' } });
    const before = await count();
    const bad: unknown[] = [
      { knockouts: { minAge: 18 } },
      { scorecard: {}, reasonCodes: {} },
      { bands: { approveMin: 590, referMin: 600, maxAutoAmount: '1.00' } },
      { bands: { ...BANDS, maxAutoAmount: 150000 } },
      { authorityLimits: { [SEED_IDS.rina]: '-1.00' } },
      { authorityLimits: { [SEED_IDS.rina]: '1000000.555' } },
      { authorityLimits: { [SEED_IDS.paolo]: '10.00' } },
      { authorityLimits: {} },
    ];
    for (const body of bad) {
      for (const res of [await draft(body), await call(ctx, 'put', `/rulesets/${d.id}`, celia, body)]) {
        expect(res.status).toBe(422);
        expect(res.headers['content-type']).toMatch(PROBLEM);
        expect(res.body.errors.length).toBeGreaterThan(0);
      }
    }
    expect(await count()).toBe(before);
    expect((await call(ctx, 'get', `/rulesets/${d.id}`, celia)).body.bands.maxAutoAmount).toBe('100000.00');
  });

  itDb('AC-S9A-03 submit locks the draft, only the maker submits, and an unpublished version is never pinned', async () => {
    const d = (await draft(LOW_AUTO)).body as RuleSetVersionDto;
    expect((await act(d.id, 'submit', leo)).status).toBe(403);
    expect(await statusOfVersion('v3')).toBe('draft');
    const a1 = await created(ctx, await newApplicant(ctx), { amount: '150000.00' });
    expect(a1.ruleSetVersion).toBe('v2');
    expect((await act(d.id, 'submit', celia)).body.status).toBe('in_review');
    expect((await call(ctx, 'put', `/rulesets/${d.id}`, celia, LOW_AUTO)).status).toBe(409);
    expect((await act(d.id, 'submit', celia)).status).toBe(409);
    const a2 = await created(ctx, await newApplicant(ctx), { amount: '150000.00' });
    expect([a2.ruleSetVersion, a2.status]).toEqual(['v2', 'Auto-approved']);
  });

  itDb('AC-S9A-04 the diff shows old and new values and the new-applications-only note', async () => {
    const d = (await draft({ bands: { ...BANDS, maxAutoAmount: '200000.00' } })).body as RuleSetVersionDto;
    const read = (await call(ctx, 'get', `/rulesets/${d.id}`, leo)).body as RuleSetDetailDto;
    expect(read.diff).toEqual([{ field: 'bands.maxAutoAmount', from: '150000.00', to: '200000.00' }]);
    expect(read.note).toMatch(/new applications only/);
    expect(((await call(ctx, 'get', `/rulesets/${V2}`, leo)).body as RuleSetDetailDto).diff).toEqual([]);
  });

  itDb('AC-S9A-05 the checker publishes: published with checker and time, the old version archived', async () => {
    const id = await publish(LOW_AUTO);
    const v3 = (await call(ctx, 'get', `/rulesets/${id}`, celia)).body as RuleSetVersionDto;
    expect(v3).toMatchObject({ status: 'published', approvedByName: 'Leo Santiago', draftedByName: 'Celia Ortiz' });
    expect(v3.publishedAt).not.toBeNull();
    expect(await statusOfVersion('v2')).toBe('archived');
    expect((await versions()).filter((v) => v.status === 'published')).toHaveLength(1);
  });

  itDb('AC-S9A-06 the maker cannot approve their own draft', async () => {
    const d = (await draft()).body as RuleSetVersionDto;
    await act(d.id, 'submit', celia);
    const res = await act(d.id, 'approve', celia);
    expect(res.status).toBe(403);
    expect(res.headers['content-type']).toMatch(PROBLEM);
    expect(await statusOfVersion('v3')).toBe('in_review');
    expect(await statusOfVersion('v2')).toBe('published');
    expect((await act(d.id, 'reject', celia, { reason: 'self review' })).status).toBe(403);
  });

  itDb('AC-S9A-07 only a version In review can be published, and simultaneous approvals publish once', async () => {
    const d = (await draft()).body as RuleSetVersionDto;
    for (const id of [d.id, V2, V1]) expect((await act(id, 'approve', leo)).status).toBe(409);
    expect((await versions()).map((v) => v.status).sort()).toEqual(['archived', 'draft', 'published']);
    await act(d.id, 'submit', celia);
    const [a, b] = await Promise.all([act(d.id, 'approve', leo), act(d.id, 'approve', leo)]);
    expect([a.status, b.status].sort()).toEqual([200, 409]);
    expect((await versions()).filter((v) => v.status === 'published').map((v) => v.version)).toEqual(['v3']);
  });

  itDb('AC-S9A-07 a version drafted from an older Published version cannot be published over a newer one', async () => {
    const a = (await draft(LOW_AUTO)).body as RuleSetVersionDto;
    const b = (await draft({ bands: { ...BANDS, referMin: 610 } }, leo)).body as RuleSetVersionDto;
    await act(a.id, 'submit', celia);
    await act(b.id, 'submit', leo);
    expect((await act(a.id, 'approve', leo)).status).toBe(200);
    const res = await act(b.id, 'approve', celia);
    expect(res.status).toBe(409);
    expect(res.body.detail).toMatch(/drafted from v2, but v3 is now Published/);
    expect(await statusOfVersion('v4')).toBe('in_review');
    expect((await versions()).filter((v) => v.status === 'published').map((v) => v.version)).toEqual(['v3']);
  });

  itDb('AC-S9A-08 a rejection needs a reason and returns the version to draft with it', async () => {
    const d = (await draft()).body as RuleSetVersionDto;
    await act(d.id, 'submit', celia);
    for (const body of [undefined, {}, { reason: '   ' }, { reason: 7 }]) expect((await act(d.id, 'reject', leo, body)).status).toBe(422);
    const res = await act(d.id, 'reject', leo, { reason: 'limit too high' });
    expect(res.body).toMatchObject({ status: 'draft', rejectionReason: 'limit too high' });
    expect((await act(d.id, 'approve', leo)).status).toBe(409);
    expect(await statusOfVersion('v2')).toBe('published');
  });

  itDb('AC-S9A-09 the change log lists each step in order with actor and time', async () => {
    const d = (await draft(LOW_AUTO)).body as RuleSetVersionDto;
    await act(d.id, 'submit', celia);
    await act(d.id, 'reject', leo, { reason: 'limit too high' });
    await act(d.id, 'submit', celia);
    await act(d.id, 'approve', leo);
    const log = (await call(ctx, 'get', '/rulesets/change-log', leo)).body as RuleSetChangeLogDto[];
    expect(log.map((l) => [l.version, l.action, l.actorName])).toEqual([
      ['v3', 'draft', 'Celia Ortiz'],
      ['v3', 'submit', 'Celia Ortiz'],
      ['v3', 'reject', 'Leo Santiago'],
      ['v3', 'submit', 'Celia Ortiz'],
      ['v3', 'publish', 'Leo Santiago'],
    ]);
    expect(log.map((l) => l.at)).toEqual([...log.map((l) => l.at)].sort());
    expect(log[2].note).toBe('limit too high');
    await expect(ctx.ds.query(`UPDATE ruleset_change_log SET note = 'x'`)).rejects.toThrow(/append-only/);
  });

  itDb('AC-S9A-10 a new application is decided with the new version and its record names it', async () => {
    await publish(LOW_AUTO);
    const app = await created(ctx, await newApplicant(ctx), { amount: '120000.00' });
    expect([app.ruleSetVersion, app.status]).toEqual(['v3', 'Referred']);
    expect(await decisionOf(app.id)).toMatchObject({ ruleSetVersion: 'v3', outcome: 'refer' });
  });

  itDb('AC-S9A-11 AC-S9A-18 an earlier application keeps its version: the v2 limit still applies and the replay matches', async () => {
    const joel = await joelReferred(ctx);
    expect(joel.ruleSetVersion).toBe('v2');
    expect([200, 201]).toContain((await recommend(ctx, joel.id, recBody())).status);
    await publish({ authorityLimits: { [SEED_IDS.rina]: '100000.00' } });
    expect((await created(ctx, await newApplicant(ctx))).ruleSetVersion).toBe('v3');
    const res = await approveCase(ctx, joel.id);
    expect([200, 201]).toContain(res.status);
    expect(((await call(ctx, 'get', `/applications/${joel.id}`, others.paolo)).body as ApplicationDto).approval).toMatchObject({ outcome: 'approved', limit: '1000000.00' });
    const replay = await call(ctx, 'post', `/applications/${joel.id}/decision/replay`, others.paolo);
    expect(replay.body).toMatchObject({ ruleSetVersion: 'v2', matchesStored: true });
  });

  itDb('AC-S9A-12 AC-S9A-20 publishing edits and deletes nothing; an archived version is readable and replays equal', async () => {
    const maria = await created(ctx, await newApplicant(ctx), { amount: '150000.00' });
    const before = (await ctx.ds.query(`SELECT count(*)::int AS n FROM decision_records`))[0].n;
    const v2Config = (await ctx.ds.query(`SELECT config FROM ruleset_versions WHERE id = $1`, [V2]))[0].config;
    await publish(LOW_AUTO);
    expect((await call(ctx, 'get', `/rulesets/${V1}`, celia)).body).toMatchObject({ version: 'v1', status: 'archived' });
    expect((await ctx.ds.query(`SELECT config FROM ruleset_versions WHERE id = $1`, [V2]))[0].config).toEqual(v2Config);
    expect(await count()).toBe(3);
    const replay = await call(ctx, 'post', `/applications/${maria.id}/decision/replay`, others.paolo);
    expect(replay.body).toMatchObject({ ruleSetVersion: 'v2', matchesStored: true });
    expect((await ctx.ds.query(`SELECT count(*)::int AS n FROM decision_records`))[0].n).toBe(before);
  });

  itDb('AC-S9A-13 rollback creates a draft with the earlier values and needs a different checker', async () => {
    await publish(LOW_AUTO);
    const res = await act(V2, 'rollback', celia);
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ version: 'v4', status: 'draft', basedOnVersion: 'v3', bands: BANDS, draftedByName: 'Celia Ortiz' });
    expect(await statusOfVersion('v3')).toBe('published');
    await act(res.body.id, 'submit', celia);
    expect((await act(res.body.id, 'approve', celia)).status).toBe(403);
    expect((await act(res.body.id, 'approve', leo)).status).toBe(200);
    expect(await statusOfVersion('v4')).toBe('published');
    expect(await statusOfVersion('v3')).toBe('archived');
    const log = (await call(ctx, 'get', '/rulesets/change-log', leo)).body as RuleSetChangeLogDto[];
    expect(log.find((l) => l.action === 'rollback')).toMatchObject({ version: 'v4', note: 'Rolled back to v2' });
  });

  itDb('AC-S9A-14 after a published rollback new applications use the restored values; in-between ones keep theirs', async () => {
    await publish(LOW_AUTO);
    const between = await created(ctx, await newApplicant(ctx), { amount: '150000.00' });
    expect([between.ruleSetVersion, between.status]).toEqual(['v3', 'Referred']);
    const rb = await act(V2, 'rollback', celia);
    await act(rb.body.id, 'submit', celia);
    await act(rb.body.id, 'approve', leo);
    const after = await created(ctx, await newApplicant(ctx), { amount: '150000.00' });
    expect([after.ruleSetVersion, after.status]).toEqual(['v4', 'Auto-approved']);
    expect(((await call(ctx, 'get', `/applications/${between.id}`, others.paolo)).body as ApplicationDto).ruleSetVersion).toBe('v3');
  });

  itDb('AC-S9A-15 rollback to an unknown version is 404, to the published or a non-archived one is 409', async () => {
    expect((await act(NOT_A_VERSION, 'rollback', celia)).status).toBe(404);
    expect((await act('not-a-uuid', 'rollback', celia)).status).toBe(404);
    expect((await act(V2, 'rollback', celia)).status).toBe(409);
    const d = (await draft()).body as RuleSetVersionDto;
    expect((await act(d.id, 'rollback', celia)).status).toBe(409);
    expect(await count()).toBe(3);
  });

  itDb('AC-S9A-16 every rule-set route is 401 without a token and 403 for the six other roles', async () => {
    const d = (await draft()).body as RuleSetVersionDto;
    const routes: [string, string, unknown?][] = [
      ['get', '/rulesets'], ['get', '/rulesets/change-log'], ['get', `/rulesets/${d.id}`], ['post', '/rulesets', {}], ['put', `/rulesets/${d.id}`, {}],
      ['post', `/rulesets/${d.id}/submit`], ['post', `/rulesets/${d.id}/approve`], ['post', `/rulesets/${d.id}/reject`, { reason: 'x' }], ['post', `/rulesets/${d.id}/rollback`],
    ];
    const before = JSON.stringify(await versions());
    for (const [method, path, body] of routes) {
      expect([method, path, (await call(ctx, method as 'get', path, undefined, body)).status]).toEqual([method, path, 401]);
      for (const [user, token] of Object.entries(others)) {
        expect([user, method, path, (await call(ctx, method as 'get', path, token, body)).status]).toEqual([user, method, path, 403]);
      }
    }
    expect(JSON.stringify(await versions())).toBe(before);
  });

  itDb('AC-S9A-16 the rule-set roles cannot act on a case, queue, booking or approval', async () => {
    const app = await created(ctx, await newApplicant(ctx));
    for (const token of [celia, leo]) {
      for (const [method, path, body] of [
        ['get', '/applications'], ['get', `/applications/${app.id}`], ['post', '/applications', {}], ['post', `/applications/${app.id}/recommendation`, {}],
        ['post', `/applications/${app.id}/approval`, {}], ['post', `/applications/${app.id}/booking`, {}], ['get', '/queues/referral'], ['get', '/queues/approval'],
      ] as [string, string, unknown?][]) {
        expect([method, path, (await call(ctx, method as 'get', path, token, body)).status]).toEqual([method, path, 403]);
      }
    }
    const me = await call(ctx, 'get', '/auth/me', celia);
    expect(me.body).toMatchObject({ role: 'credit_risk_manager', username: 'celia' });
    expect((await call(ctx, 'get', '/auth/me', leo)).body).toMatchObject({ role: 'tenant_admin' });
  });

  itDb('AC-S9A-19 with nothing published, F1 Maria, F2 Joel and F6 Ramon decide exactly as before', async () => {
    const maria = await created(ctx, await newApplicant(ctx), { amount: '150000.00', tenorMonths: 24 });
    expect([maria.status, maria.ruleSetVersion]).toEqual(['Auto-approved', 'v2']);
    expect(await decisionOf(maria.id)).toMatchObject({ score: 742, grade: 'A', outcome: 'auto_approve' });
    const joel = await joelReferred(ctx);
    expect([joel.status, joel.ruleSetVersion]).toEqual(['Referred', 'v2']);
    const ramon = await created(ctx, await personaApplicant(ctx, 'ramon'), { amount: '50000.00' });
    expect(ramon.status).toBe('Declined');
  });

  itDb('AC-S9A-16 the seeded rows are what the tests above assume', async () => {
    expect((await ctx.ds.query(`SELECT count(*)::int AS n FROM users WHERE tenant_id = $1 AND role IN ('credit_risk_manager','tenant_admin')`, [TENANT_ID]))[0].n).toBe(2);
  });
});
