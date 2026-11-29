import { BUREAU_PORT, CORE_PORT, DISBURSEMENT_PORT, KYC_AML_PORT } from '@whitebank/contracts';
import { SEED_IDS, insertTestPersonas, testing } from '@whitebank/base';
import { RuleSetChangeLogDto, RuleSetTestRunDto, RuleSetVersionDto, TEST_RUN_NOT_RUN_REASON, TestRunRow, testRunNote } from '@whitebank/core';
import { signIn } from '../../test-utils';
import { Ctx, PROBLEM, boot, call, created, itDb, newApplicant, personaApplicant, shutdown } from '../f2/f2-support';

const V1 = SEED_IDS.ruleSetV1;
const V2 = SEED_IDS.ruleSetV2;
const NOT_A_VERSION = '99999999-9999-4999-8999-999999999999';
const LIVE_BANDS = { approveMin: 700, referMin: 600, maxAutoAmount: '150000.00' };
const BAND_KEYS = ['applicationId', 'applicantName', 'storedVersion', 'stored', 'live', 'tested', 'status', 'changesVsStored', 'changesVsLive', 'reason'];
const RESULT_KEYS = ['band', 'outcome', 'reasonCodes', 'score'];
const TABLES = ['decision_records', 'applications', 'check_results', 'case_history'];

describe('S9b acceptance: decision test harness over historical applications', () => {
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

  const draft = async (approveMin = 700, token = celia) => call(ctx, 'post', '/rulesets', token, { bands: { ...LIVE_BANDS, approveMin } });
  const run = (id: string, token: string | undefined = celia) => call(ctx, 'post', `/rulesets/${id}/test-run`, token);
  const dto = (res: { body: unknown }) => res.body as RuleSetTestRunDto;
  const logRuns = async () => ((await call(ctx, 'get', '/rulesets/change-log', celia)).body as RuleSetChangeLogDto[]).filter((l) => l.action === 'test_run');
  const rowOf = (r: RuleSetTestRunDto, applicationId: string) => r.rows.find((x) => x.applicationId === applicationId) as TestRunRow;
  const dump = async () => {
    const out: Record<string, unknown> = {};
    for (const t of TABLES) out[t] = await ctx.ds.query(`SELECT * FROM ${t} ORDER BY 1`);
    return JSON.stringify(out);
  };

  /** Maria (F1, auto-approved), Joel (F2, referred) and Ramon (F6, declined), all decided through the API under v2. */
  async function decided() {
    const maria = await created(ctx, await newApplicant(ctx), { amount: '150000.00', tenorMonths: 24 });
    const joel = await created(ctx, await personaApplicant(ctx, 'joel'), { amount: '200000.00', tenorMonths: 36 });
    const ramon = await created(ctx, await personaApplicant(ctx, 'ramon'), { amount: '50000.00' });
    return { maria, joel, ramon };
  }
  const storedScore = async (applicationId: string): Promise<number | null> =>
    (await ctx.ds.query(`SELECT score FROM decision_records WHERE application_id = $1`, [applicationId]))[0].score;

  /** A decision record inserted straight into the database (fixture): an application with no record yet, then the record. */
  async function insertRecord(ruleSetVersion: string, inputs: unknown, like: { score: number | null; grade: string | null; band: string | null; outcome: string; reasonCodes?: unknown[] }) {
    const applicantId = await newApplicant(ctx, undefined, 'Fixture Applicant');
    const appId = await testing.createApplicationInStatus(ctx.ds, { status: 'Submitted', amount: '150000.00', tenorMonths: 24, applicantId, ruleSetId: ruleSetVersion === 'v1' ? V1 : V2 });
    await ctx.ds.query(
      `INSERT INTO decision_records (tenant_id, application_id, ruleset_version, scorecard_version, inputs, rule_results, score, grade, band, factor_points, reason_codes, outcome)
       SELECT tenant_id, id, $2, 'v1', $3, '[]', $4, $5, $6, '[]', $7, $8 FROM applications WHERE id = $1`,
      [appId, ruleSetVersion, JSON.stringify(inputs), like.score, like.grade, like.band, JSON.stringify(like.reasonCodes ?? []), like.outcome],
    );
    return appId;
  }

  itDb('AC-S9B-01 a Draft run returns one row per decided application with the full row and response shape', async () => {
    const { maria, joel, ramon } = await decided();
    const d = (await draft()).body as RuleSetVersionDto;
    const res = await run(d.id);
    expect(res.status).toBe(200);
    const body = dto(res);
    expect(body).toMatchObject({ ruleSetVersion: 'v3', inForceVersion: 'v2', simulated: true });
    expect(body.rows).toHaveLength(3);
    expect(body.summary).toMatchObject({ tested: 3, notRun: 0 });
    expect(body.rows.map((r) => r.applicationId).sort()).toEqual([maria.id, joel.id, ramon.id].sort());
    for (const r of body.rows) {
      expect(Object.keys(r).sort()).toEqual([...BAND_KEYS].sort());
      for (const part of [r.stored, r.live, r.tested]) expect(Object.keys(part as object).sort()).toEqual(RESULT_KEYS);
      expect(r.storedVersion).toBe('v2');
    }
    expect(rowOf(body, maria.id)).toMatchObject({ applicantName: 'Test Applicant', stored: { outcome: 'auto_approve', score: 742, band: 'approve' } });
    expect(rowOf(body, joel.id).stored.outcome).toBe('refer');
    expect(rowOf(body, ramon.id).stored).toMatchObject({ outcome: 'decline', score: null, band: null });
  });

  itDb('AC-S9B-01 a version in review, the Published version and an Archived version can be run too', async () => {
    await decided();
    const d = (await draft()).body as RuleSetVersionDto;
    await call(ctx, 'post', `/rulesets/${d.id}/submit`, celia);
    const cases: [string, string][] = [[d.id, 'v3'], [V2, 'v2'], [V1, 'v1']];
    for (const [id, version] of cases) {
      const res = await run(id);
      expect([version, res.status]).toEqual([version, 200]);
      expect(dto(res)).toMatchObject({ ruleSetVersion: version, inForceVersion: 'v2', simulated: true });
      expect(dto(res).rows).toHaveLength(3);
    }
  });

  itDb('AC-S9B-02 raising the approve minimum above a score turns an auto-approve into a refer and the summary counts it', async () => {
    const { maria, joel, ramon } = await decided();
    const d = (await draft(743)).body as RuleSetVersionDto; // Maria stored 742
    const body = dto(await run(d.id));
    expect(rowOf(body, maria.id)).toMatchObject({ status: 'changed', changesVsStored: { outcome: { from: 'auto_approve', to: 'refer' } }, changesVsLive: { outcome: { from: 'auto_approve', to: 'refer' } } });
    expect(rowOf(body, maria.id).tested?.outcome).toBe('refer');
    expect(rowOf(body, ramon.id).status).toBe('unchanged');
    expect(rowOf(body, joel.id).tested?.outcome).toBe('refer');
    expect(body.summary.vsStored.outcomeChanges).toEqual([{ from: 'auto_approve', to: 'refer', count: 1 }]);
    expect(body.summary.vsLive.outcomeChanges).toEqual([{ from: 'auto_approve', to: 'refer', count: 1 }]);
    expect(body.summary.vsStored.changed).toBeGreaterThanOrEqual(1);
    expect(body.summary.changed).toBe(body.rows.filter((r) => r.status === 'changed').length);
    expect(body.summary.changed + body.summary.unchanged + body.summary.notRun).toBe(body.summary.tested);
  });

  itDb('AC-S9B-02 a difference that comes only from an older pinned version shows against the stored decision and not against the live version', async () => {
    const { joel } = await decided();
    const source = (await ctx.ds.query(`SELECT inputs, score, grade, band FROM decision_records WHERE application_id = $1`, [joel.id]))[0];
    // Joel's inputs (thin file) as v1 decided them: v1 has no thin-file referral, so it auto-approved.
    const pinned = await insertRecord('v1', source.inputs, { score: source.score, grade: source.grade, band: source.band, outcome: 'auto_approve' });
    const d = (await draft(700)).body as RuleSetVersionDto; // the live version's bands
    const body = dto(await run(d.id));
    const row = rowOf(body, pinned);
    expect(row.storedVersion).toBe('v1');
    expect(row.changesVsStored?.outcome).toEqual({ from: 'auto_approve', to: 'refer' });
    expect(row.changesVsStored?.reasonCodesAdded).toContain('RF_THIN_FILE');
    expect(row.status).toBe('changed');
    expect(row.changesVsLive).toMatchObject({ outcome: null, score: null, band: null, reasonCodesAdded: [], reasonCodesRemoved: [] });
    expect(rowOf(body, joel.id).status).toBe('unchanged');
    expect(body.summary.vsLive.changed).toBe(0);
    expect(body.summary.vsStored.changed).toBe(1);
  });

  itDb('AC-S9B-03 a run calls no port and leaves decision records, applications, check results and case history identical', async () => {
    await decided();
    await insertRecord('v2', { application: { amount: '1.00', tenorMonths: 12 } }, { score: null, grade: null, band: null, outcome: 'refer' });
    const d = (await draft(743)).body as RuleSetVersionDto;
    const spies = [BUREAU_PORT, KYC_AML_PORT, CORE_PORT, DISBURSEMENT_PORT].flatMap((token) => {
      const port = ctx.app.get(token, { strict: false }) as Record<string, (...a: unknown[]) => unknown>;
      return Object.getOwnPropertyNames(Object.getPrototypeOf(port)).filter((k) => typeof port[k] === 'function' && k !== 'constructor').map((k) => jest.spyOn(port, k));
    });
    expect(spies.length).toBeGreaterThanOrEqual(5);
    const before = await dump();
    const rows = (await ctx.ds.query(`SELECT count(*)::int AS n FROM decision_records`))[0].n;
    for (const id of [d.id, V1, V2]) expect((await run(id)).status).toBe(200);
    expect(spies.flatMap((s) => s.mock.calls)).toEqual([]);
    expect(await dump()).toBe(before);
    expect((await ctx.ds.query(`SELECT count(*)::int AS n FROM decision_records`))[0].n).toBe(rows);
    spies.forEach((s) => s.mockRestore());
  });

  itDb('AC-S9B-04 a record with unusable inputs is listed as not run with the reason, the other rows and counts come back with 200', async () => {
    const { maria } = await decided();
    const bad = await insertRecord('v2', { application: { amount: '150000.00', tenorMonths: 24 } }, { score: 742, grade: 'A', band: 'approve', outcome: 'auto_approve' });
    const d = (await draft(743)).body as RuleSetVersionDto;
    const res = await run(d.id);
    expect(res.status).toBe(200);
    const body = dto(res);
    expect(rowOf(body, bad)).toMatchObject({ status: 'not_run', live: null, tested: null, changesVsStored: null, changesVsLive: null, reason: TEST_RUN_NOT_RUN_REASON });
    expect(rowOf(body, bad).stored).toMatchObject({ outcome: 'auto_approve', score: 742 });
    expect(body.summary).toMatchObject({ tested: 4, notRun: 1 });
    expect(rowOf(body, maria.id).status).toBe('changed');
    expect(body.rows.filter((r) => r.status !== 'not_run').every((r) => r.reason === null)).toBe(true);
    expect(body.rows).toHaveLength(4);
  });

  itDb('AC-S9B-05 an unknown version id and a non-uuid id return 404 problem+json and add no change-log row', async () => {
    await decided();
    const before = (await call(ctx, 'get', '/rulesets/change-log', celia)).body as RuleSetChangeLogDto[];
    for (const id of [NOT_A_VERSION, 'not-a-uuid']) {
      const res = await run(id);
      expect([id, res.status]).toEqual([id, 404]);
      expect(res.headers['content-type']).toMatch(PROBLEM);
    }
    expect(((await call(ctx, 'get', '/rulesets/change-log', celia)).body as RuleSetChangeLogDto[])).toEqual(before);
    expect(await logRuns()).toHaveLength(0);
  });

  itDb('AC-S9B-06 testing the version in force shows no difference against live for any record, and none against stored for v2-pinned ones', async () => {
    const { maria, joel, ramon } = await decided();
    const body = dto(await run(V2));
    expect(body.ruleSetVersion).toBe('v2');
    for (const r of body.rows) {
      expect([r.applicationId, r.status]).toEqual([r.applicationId, 'unchanged']);
      expect(r.changesVsLive).toMatchObject({ outcome: null, score: null, band: null, reasonCodesAdded: [], reasonCodesRemoved: [] });
      expect(r.tested).toEqual(r.live);
    }
    for (const a of [maria, joel, ramon]) {
      expect(rowOf(body, a.id).changesVsStored).toMatchObject({ outcome: null, score: null, band: null, reasonCodesAdded: [], reasonCodesRemoved: [] });
      expect(rowOf(body, a.id).tested).toEqual(rowOf(body, a.id).stored);
    }
    expect(body.summary).toMatchObject({ changed: 0, unchanged: 3, vsStored: { changed: 0, outcomeChanges: [] }, vsLive: { changed: 0, outcomeChanges: [] } });
  });

  itDb('AC-S9B-06 a band-only draft changes exactly the applications whose score lies between the live and the new approve minimum', async () => {
    const { maria, joel, ramon } = await decided();
    const scores = new Map<string, number | null>();
    for (const a of [maria, joel, ramon]) scores.set(a.id, await storedScore(a.id));
    const d = (await draft(743)).body as RuleSetVersionDto;
    const body = dto(await run(d.id));
    // The tested and live scores come from the same inputs, so only bands can differ against live.
    const movedVsLive = body.rows.filter((r) => r.changesVsLive?.band !== null && r.changesVsLive !== null).map((r) => r.applicationId);
    const expected = [maria, joel, ramon].filter((a) => {
      const s = scores.get(a.id);
      return s !== null && s !== undefined && s >= 700 && s < 743;
    }).map((a) => a.id);
    expect(movedVsLive.sort()).toEqual(expected.sort());
    expect(expected).toContain(maria.id);
    for (const r of body.rows) if (r.changesVsLive) expect([r.applicationId, r.changesVsLive.score]).toEqual([r.applicationId, null]);
    expect(rowOf(body, ramon.id).changesVsLive?.band).toBeNull();
    // boundary: a minimum equal to Maria's score (742) leaves her band alone, 743 moves it (checked above)
    const edge = (await draft(742)).body as RuleSetVersionDto;
    expect(rowOf(dto(await run(edge.id)), maria.id)).toMatchObject({ status: 'unchanged', changesVsLive: { band: null, outcome: null } });
  });

  itDb('AC-S9B-07 each run adds one test_run log entry with actor, version and the summary counts, and running twice adds two', async () => {
    await decided();
    await insertRecord('v2', { application: { amount: '1.00', tenorMonths: 12 } }, { score: null, grade: null, band: null, outcome: 'refer' });
    const d = (await draft(743)).body as RuleSetVersionDto;
    expect(await logRuns()).toHaveLength(0);
    const first = dto(await run(d.id));
    const afterOne = await logRuns();
    expect(afterOne).toHaveLength(1);
    expect(afterOne[0]).toMatchObject({ version: 'v3', action: 'test_run', actorName: 'Celia Ortiz', note: testRunNote(first.summary) });
    expect(afterOne[0].note).toBe(`tested 4, changed ${first.summary.changed}, not run 1`);
    expect(first.summary.changed).toBeGreaterThanOrEqual(1);
    expect(Number.isNaN(Date.parse(afterOne[0].at))).toBe(false);
    const second = dto(await run(d.id, leo));
    const afterTwo = await logRuns();
    expect(afterTwo).toHaveLength(2);
    expect(afterTwo[1]).toMatchObject({ version: 'v3', action: 'test_run', actorName: 'Leo Santiago', note: testRunNote(second.summary) });
    expect(second.rows).toEqual(first.rows); // results are not stored, a rerun gives the current answer
    await expect(ctx.ds.query(`UPDATE ruleset_change_log SET note = 'x'`)).rejects.toThrow(/append-only/);
  });

  itDb('AC-S9B-08 the route is 401 without a token and 403 for the six other roles, and nothing is logged', async () => {
    await decided();
    const d = (await draft()).body as RuleSetVersionDto;
    expect((await call(ctx, 'post', `/rulesets/${d.id}/test-run`)).status).toBe(401); // no token (run() would default to Celia's)
    for (const [user, token] of Object.entries(others)) expect([user, (await run(d.id, token)).status]).toEqual([user, 403]);
    expect(await logRuns()).toHaveLength(0);
  });

  itDb('AC-S9B-08 both rule-set roles may run: the maker on their own Draft, the checker on the version in review', async () => {
    await decided();
    const d = (await draft()).body as RuleSetVersionDto;
    expect((await run(d.id, celia)).status).toBe(200);
    expect((await call(ctx, 'post', `/rulesets/${d.id}/submit`, celia)).status).toBe(200);
    const checker = await run(d.id, leo);
    expect(checker.status).toBe(200);
    expect(dto(checker)).toMatchObject({ ruleSetVersion: 'v3', simulated: true });
    expect((await logRuns()).map((l) => l.actorName)).toEqual(['Celia Ortiz', 'Leo Santiago']);
  });
  itDb('AC-S9B-10 seeded demo: a draft above the stored score of Maria moves her to refer, the other seeded decisions stay unless their score is in the moved range', async () => {
    const { maria, joel, ramon } = await decided();
    const mariaScore = (await storedScore(maria.id)) as number;
    const d = (await draft(mariaScore + 1)).body as RuleSetVersionDto;
    const body = dto(await run(d.id));
    expect(rowOf(body, maria.id)).toMatchObject({ status: 'changed', changesVsLive: { outcome: { from: 'auto_approve', to: 'refer' } } });
    for (const other of [joel, ramon]) {
      const score = await storedScore(other.id);
      const inRange = score !== null && score >= 700 && score <= mariaScore;
      expect([other.id, rowOf(body, other.id).status === 'changed']).toEqual([other.id, inRange]);
    }
  });
});
