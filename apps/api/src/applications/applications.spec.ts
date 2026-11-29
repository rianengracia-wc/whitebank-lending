import { randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import { DataSource } from 'typeorm';
import request from 'supertest';
import { RULESET_V1, SEED_IDS, TENANT_ID, TEST_PERSONAS, createDataSource, insertTestPersonas, testing } from '@whitebank/base';
import type { ApplicationDto, DecisionDto, HistoryEntryDto } from '@whitebank/core';
import { createTestApp, signIn } from '../test-utils';

const url = process.env.DATABASE_URL;
const itDb = testing.itWithDb;
const PROBLEM = /application\/problem\+json/;

describe('applications, decisions and history over HTTP', () => {
  let app: INestApplication;
  let ds: DataSource;
  let tokens: Record<'paolo' | 'rina' | 'marco' | 'ella', string>;

  const http = () => request(app.getHttpServer());
  const as = (t: string) => ({ Authorization: `Bearer ${t}` });

  /** A fresh applicants row for a core customer, so each test can submit without tripping the duplicate rule. */
  const applicantFor = async (customerId: string = SEED_IDS.mariaCustomer): Promise<string> => {
    const id = randomUUID();
    await ds.query(`INSERT INTO applicants (id, tenant_id, name, customer_id) VALUES ($1,$2,$3,$4)`, [id, TENANT_ID, `Applicant ${id.slice(0, 6)}`, customerId]);
    return id;
  };
  const body = (applicantId: string, over: Record<string, unknown> = {}) => ({
    applicantId,
    productId: SEED_IDS.product,
    amount: '150000.00',
    tenorMonths: 24,
    consents: ['credit_check', 'data_processing', 'terms'],
    ...over,
  });
  const submit = (payload: unknown, token = tokens.paolo) => http().post('/applications').set(as(token)).send(payload as object);
  const submitFor = async (customerId?: string, over: Record<string, unknown> = {}) => {
    const res = await submit(body(await applicantFor(customerId), over));
    expect(res.status).toBe(201);
    return res.body as ApplicationDto;
  };
  const count = async (table: string, where = '1=1', args: unknown[] = []) => Number((await ds.query(`SELECT count(*) AS n FROM ${table} WHERE ${where}`, args))[0].n);
  const applicationCount = () => count('applications');

  beforeAll(async () => {
    if (!url) return;
    ds = createDataSource(url);
    await ds.initialize();
    await testing.resetAndSeed(ds);
    await insertTestPersonas(ds);
    app = await createTestApp(url);
    tokens = { paolo: await signIn(app, 'paolo'), rina: await signIn(app, 'rina'), marco: await signIn(app, 'marco'), ella: await signIn(app, 'ella') };
  });
  afterAll(async () => {
    await app?.close();
    if (ds?.isInitialized) await ds.destroy();
  });

  // ---- application-intake ----

  itDb('AC-F1-04 seeded applicants and products can be listed', async () => {
    const applicants = await http().get('/applicants').set(as(tokens.paolo));
    expect(applicants.status).toBe(200);
    expect(applicants.body).toContainEqual({ id: SEED_IDS.mariaApplicant, name: 'Maria Santos' });
    const products = await http().get('/products').set(as(tokens.paolo));
    expect(products.body[0]).toMatchObject({ id: SEED_IDS.product, code: 'PL', minAmount: '20000.00', maxAmount: '500000.00' });
  });

  itDb('AC-F1-04 create an application for Maria, read it back and see it in the list', async () => {
    const res = await submit(body(SEED_IDS.mariaApplicant));
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ applicantName: 'Maria Santos', amount: '150000.00', tenorMonths: 24, status: 'Auto-approved', ruleSetVersion: 'v2', simulated: true });
    expect(res.body.id).toEqual(expect.any(String));

    const again = await http().get(`/applications/${res.body.id}`).set(as(tokens.paolo));
    expect(again.status).toBe(200);
    expect(again.body).toEqual(res.body);

    const list = await http().get('/applications').set(as(tokens.paolo));
    expect(list.body).toContainEqual(expect.objectContaining({ id: res.body.id, applicantName: 'Maria Santos', amount: '150000.00', status: 'Auto-approved' }));

    const history: HistoryEntryDto[] = (await http().get(`/applications/${res.body.id}/history`).set(as(tokens.paolo))).body;
    expect(history[0]).toMatchObject({ action: 'Submitted', fromStatus: null, toStatus: 'Submitted', actorType: 'user', actorName: 'Paolo Tan' });
  });

  itDb('AC-F1-04 caller-supplied applicant details are not trusted', async () => {
    const res = await submit(body(await applicantFor(), { monthlyIncome: '1.00', income: '1.00', age: 17, name: 'Mallory' }));
    expect(res.status).toBe(201);
    expect(res.body.applicantName).not.toBe('Mallory');
    const decision: DecisionDto & { inputs?: unknown } = (await http().get(`/applications/${res.body.id}/decision`).set(as(tokens.paolo))).body;
    expect(decision.outcome).toBe('auto_approve');
    const [row] = await ds.query(`SELECT inputs FROM decision_records WHERE application_id = $1`, [res.body.id]);
    expect(row.inputs.customer).toMatchObject({ monthlyIncome: '90000.00', dateOfBirth: '1990-03-14' });
  });

  itDb('AC-F1-05 an amount below or above the limit is rejected with a field error and no record', async () => {
    const before = await applicationCount();
    const applicant = await applicantFor();
    for (const amount of ['19999.99', '500000.01']) {
      const res = await submit(body(applicant, { amount }));
      expect(res.status).toBe(422);
      expect(res.headers['content-type']).toMatch(PROBLEM);
      expect(res.body.errors).toContainEqual(expect.objectContaining({ field: 'amount' }));
    }
    expect(await applicationCount()).toBe(before);
  });

  itDb('AC-F1-05 the amount limits themselves are accepted and decided', async () => {
    for (const amount of ['20000.00', '500000.00']) {
      const res = await submit(body(await applicantFor(), { amount }));
      expect(res.status).toBe(201);
      expect(['Auto-approved', 'Referred', 'Declined']).toContain(res.body.status);
    }
  });

  itDb('AC-F1-06 a tenor outside the limit is rejected, the limits are accepted', async () => {
    const before = await applicationCount();
    const applicant = await applicantFor();
    for (const tenorMonths of [5, 61]) {
      const res = await submit(body(applicant, { tenorMonths }));
      expect(res.status).toBe(422);
      expect(res.body.errors).toContainEqual(expect.objectContaining({ field: 'tenorMonths' }));
    }
    expect(await applicationCount()).toBe(before);
    for (const tenorMonths of [6, 60]) expect((await submit(body(await applicantFor(), { tenorMonths }))).status).toBe(201);
  });

  itDb('AC-F1-24 an amount sent as a JSON number or with extra decimals is rejected', async () => {
    const before = await applicationCount();
    const applicant = await applicantFor();
    for (const amount of [150000, '1000.005']) {
      const res = await submit(body(applicant, { amount }));
      expect(res.status).toBe(422);
      expect(res.body.errors).toContainEqual(expect.objectContaining({ field: 'amount' }));
    }
    expect(await applicationCount()).toBe(before);
  });

  itDb('AC-F1-07 a missing required field is rejected', async () => {
    const before = await applicationCount();
    const { applicantId, ...rest } = body('x');
    void applicantId;
    const res = await submit(rest);
    expect(res.status).toBe(422);
    expect(res.body.errors).toContainEqual(expect.objectContaining({ field: 'applicantId' }));
    expect(await applicationCount()).toBe(before);
  });

  for (const missing of ['credit_check', 'data_processing', 'terms']) {
    itDb(`AC-F1-07 a missing ${missing} consent is rejected and named`, async () => {
      const before = await applicationCount();
      const consents = ['credit_check', 'data_processing', 'terms'].filter((c) => c !== missing);
      const res = await submit(body(await applicantFor(), { consents }));
      expect(res.status).toBe(422);
      expect(res.body.errors).toEqual([{ field: 'consents', message: `Missing consent: ${missing}` }]);
      expect(await applicationCount()).toBe(before);
    });
  }

  itDb('AC-F1-07 consents are stored with timestamp, terms version and channel', async () => {
    const created = await submitFor();
    expect(created.consents.map((c) => c.type).sort()).toEqual(['credit_check', 'data_processing', 'terms']);
    for (const c of created.consents) {
      expect(c).toMatchObject({ termsVersion: RULESET_V1.termsVersion, channel: 'staff' });
      expect(Number.isNaN(Date.parse(c.grantedAt))).toBe(false);
    }
  });

  itDb('AC-F1-08 approver, loan ops and supervisor cannot create an application, and a missing token is 401', async () => {
    const before = await applicationCount();
    const applicant = await applicantFor();
    for (const t of [tokens.rina, tokens.marco, tokens.ella]) {
      const res = await submit(body(applicant), t);
      expect(res.status).toBe(403);
      expect(res.headers['content-type']).toMatch(PROBLEM);
    }
    expect((await http().post('/applications').send(body(applicant))).status).toBe(401);
    expect(await applicationCount()).toBe(before);
  });

  itDb('AC-F1-09 a second open application is rejected, and a new one is allowed once the first is Booked', async () => {
    const applicant = await applicantFor();
    const first = await submit(body(applicant));
    expect(first.status).toBe(201);
    const before = await applicationCount();
    const second = await submit(body(applicant));
    expect(second.status).toBe(409);
    expect(second.headers['content-type']).toMatch(PROBLEM);
    expect(await applicationCount()).toBe(before);

    await ds.query(`UPDATE applications SET status = 'Booked' WHERE id = $1`, [first.body.id]);
    expect((await submit(body(applicant))).status).toBe(201);
  });

  itDb('AC-F1-09 a Declined application does not block a new one', async () => {
    const applicant = await applicantFor(TEST_PERSONAS.age66.customerId);
    const first = await submit(body(applicant));
    expect(first.body.status).toBe('Declined');
    expect((await submit(body(applicant))).status).toBe(201);
  });

  // ---- visibility ----

  itDb('role visibility, the loan officer sees every application (the approver no longer does, AC-F2-07)', async () => {
    const auto = await submitFor();
    // A28 is superseded for the approver (AC-F2-07): only the officer sees every case.
    for (const t of [tokens.paolo]) {
      const list: ApplicationDto[] = (await http().get('/applications').set(as(t))).body;
      expect(list.map((a) => a.id)).toContain(auto.id);
      expect((await http().get(`/applications/${auto.id}`).set(as(t))).status).toBe(200);
    }
  });

  itDb('role visibility, loan ops sees only accepted cases onward and cannot open the rest', async () => {
    const auto = await testing.createApplicationInStatus(ds, { status: 'Auto-approved' });
    const accepted = await testing.createApplicationInStatus(ds, { status: 'Offer accepted' });
    for (const t of [tokens.marco, tokens.ella]) {
      const list: ApplicationDto[] = (await http().get('/applications').set(as(t))).body;
      expect(list.map((a) => a.id)).toContain(accepted);
      expect(list.map((a) => a.id)).not.toContain(auto);
      expect(list.every((a) => ['Offer accepted', 'Pending booking approval', 'Booked'].includes(a.status))).toBe(true);
      for (const path of [`/applications/${auto}`, `/applications/${auto}/history`, `/applications/${auto}/decision`]) {
        const res = await http().get(path).set(as(t));
        expect(res.status).toBe(403);
        expect(res.headers['content-type']).toMatch(PROBLEM);
      }
      expect((await http().get(`/applications/${accepted}`).set(as(t))).status).toBe(200);
    }
  });

  itDb('case history, history respects visibility and the accepted case history is readable by loan ops', async () => {
    const submitted = await testing.createApplicationInStatus(ds, { status: 'Submitted' });
    expect((await http().get(`/applications/${submitted}/history`).set(as(tokens.marco))).status).toBe(403);
    const accepted = await testing.createApplicationInStatus(ds, { status: 'Offer accepted' });
    const res = await http().get(`/applications/${accepted}/history`).set(as(tokens.marco));
    expect(res.status).toBe(200);
    expect(res.body.at(-1).toStatus).toBe('Offer accepted');
  });

  itDb('an unknown or malformed application id is 404', async () => {
    expect((await http().get(`/applications/${randomUUID()}`).set(as(tokens.paolo))).status).toBe(404);
    expect((await http().get('/applications/not-a-uuid/history').set(as(tokens.paolo))).status).toBe(404);
  });

  // ---- credit decisioning ----

  itDb('AC-F1-12 the three outcomes set Auto-approved, Referred and Declined, with history in order', async () => {
    const maria = await submitFor();
    expect(maria.status).toBe('Auto-approved');
    const refer = await submitFor(TEST_PERSONAS.referBand.customerId, { amount: '100000.00' });
    expect(refer.status).toBe('Referred');
    const declined = await submitFor(TEST_PERSONAS.age66.customerId);
    expect(declined.status).toBe('Declined');

    const history: HistoryEntryDto[] = (await http().get(`/applications/${maria.id}/history`).set(as(tokens.paolo))).body;
    expect(history.map((h) => [h.fromStatus, h.toStatus])).toEqual([[null, 'Submitted'], ['Submitted', 'Auto-approved']]);
    expect(history[1]).toMatchObject({ actorType: 'system', actorName: 'system', simulated: true, note: { outcome: 'auto_approve', score: 742, grade: 'A', reasonCodes: [] } });
    for (let i = 1; i < history.length; i++) expect(Date.parse(history[i].createdAt)).toBeGreaterThanOrEqual(Date.parse(history[i - 1].createdAt));

    const dHistory: HistoryEntryDto[] = (await http().get(`/applications/${declined.id}/history`).set(as(tokens.paolo))).body;
    expect(dHistory[1].note).toMatchObject({ outcome: 'decline', score: null, reasonCodes: ['KO_AGE'] });
  });

  itDb('AC-F1-15 the decision record holds every field, labelled simulated, exactly one per application', async () => {
    const maria = await submitFor();
    const first: DecisionDto = (await http().get(`/applications/${maria.id}/decision`).set(as(tokens.paolo))).body;
    const second: DecisionDto = (await http().get(`/applications/${maria.id}/decision`).set(as(tokens.paolo))).body;
    expect(second).toEqual(first);
    expect(first).toMatchObject({ applicationId: maria.id, ruleSetVersion: 'v2', scorecardVersion: 'v1', outcome: 'auto_approve', score: 742, grade: 'A', band: 'approve', simulated: true });
    expect(first.ruleResults.map((r) => r.rule)).toEqual(['age', 'sanctions', 'existing_default', 'debt_to_income']);
    expect(first.factorPoints.map((f) => f.points)).toEqual([60, 40, 30, 20, 12]);
    expect(Number.isNaN(Date.parse(first.createdAt))).toBe(false);
    const [row] = await ds.query(`SELECT inputs FROM decision_records WHERE application_id = $1`, [maria.id]);
    expect(row.inputs).toMatchObject({ application: { amount: '150000.00', tenorMonths: 24 }, kyc: { sanctionsHit: false } });
    expect(await count('decision_records', 'application_id = $1', [maria.id])).toBe(1);
    const checks = await ds.query(`SELECT kind, raw, simulated FROM check_results WHERE application_id = $1 ORDER BY kind`, [maria.id]);
    expect(checks.map((c: { kind: string }) => c.kind)).toEqual(['bureau', 'kyc_aml']);
    expect(checks.every((c: { raw: unknown; simulated: boolean }) => c.raw && c.simulated)).toBe(true);
  });

  itDb('AC-F1-16 replay equals the stored result, a knockout replay has no score, and replay changes nothing', async () => {
    const maria = await submitFor();
    const stored: DecisionDto = (await http().get(`/applications/${maria.id}/decision`).set(as(tokens.paolo))).body;
    const replay = await http().post(`/applications/${maria.id}/decision/replay`).set(as(tokens.paolo));
    expect(replay.status).toBe(200);
    expect(replay.body).toMatchObject({ outcome: 'auto_approve', score: 742, grade: 'A', matchesStored: true });
    expect(await count('decision_records', 'application_id = $1', [maria.id])).toBe(1);
    expect((await http().get(`/applications/${maria.id}/decision`).set(as(tokens.paolo))).body).toEqual(stored);

    const ko = await submitFor(TEST_PERSONAS.sanctionsHit.customerId);
    const koReplay = await http().post(`/applications/${ko.id}/decision/replay`).set(as(tokens.paolo));
    expect(koReplay.body).toMatchObject({ outcome: 'decline', score: null, matchesStored: true });
    const historyBefore = await count('case_history', 'application_id = $1', [ko.id]);
    await http().post(`/applications/${ko.id}/decision/replay`).set(as(tokens.paolo));
    expect(await count('case_history', 'application_id = $1', [ko.id])).toBe(historyBefore);
  });

  itDb('AC-F1-17 PUT, PATCH and DELETE on the decision resource are refused with problem+json', async () => {
    const maria = await submitFor();
    const before = (await http().get(`/applications/${maria.id}/decision`).set(as(tokens.paolo))).body;
    for (const method of ['put', 'patch', 'delete'] as const) {
      const res = await http()[method](`/applications/${maria.id}/decision`).set(as(tokens.paolo)).send({ outcome: 'decline' });
      expect(res.status).toBeGreaterThanOrEqual(400);
      expect(res.status).toBeLessThan(500);
      expect(res.headers['content-type']).toMatch(PROBLEM);
    }
    expect((await http().get(`/applications/${maria.id}/decision`).set(as(tokens.paolo))).body).toEqual(before);
  });

  // ---- pinned versions (last: it leaves a v3 rule set in the database) ----

  itDb('AC-F1-10 a newer rule set v3 leaves an earlier application on v2, decided and replayed under v2', async () => {
    const earlier = await submitFor();
    expect(earlier.ruleSetVersion).toBe('v2');

    // v3 only lowers the auto-approval ceiling, so under v3 the same 150,000.00 request would be referred.
    const v3 = { ...RULESET_V1, version: 'v3', termsVersion: 'v4.0', bands: { ...RULESET_V1.bands, maxAutoAmount: '100000.00' } };
    await ds.query(`UPDATE ruleset_versions SET status = 'archived' WHERE status = 'published'`);
    await ds.query(`INSERT INTO ruleset_versions (tenant_id, product_id, version, config, status, published_at) VALUES ($1,$2,'v3',$3,'published', now())`, [TENANT_ID, SEED_IDS.product, JSON.stringify(v3)]);

    const read = (await http().get(`/applications/${earlier.id}`).set(as(tokens.paolo))).body as ApplicationDto;
    expect(read.ruleSetVersion).toBe('v2');
    const record: DecisionDto = (await http().get(`/applications/${earlier.id}/decision`).set(as(tokens.paolo))).body;
    expect(record).toMatchObject({ ruleSetVersion: 'v2', outcome: 'auto_approve' });
    const replay = await http().post(`/applications/${earlier.id}/decision/replay`).set(as(tokens.paolo));
    expect(replay.body).toMatchObject({ ruleSetVersion: 'v2', outcome: 'auto_approve', matchesStored: true });

    const later = await submitFor();
    expect(later.ruleSetVersion).toBe('v3');
    expect(later.status).toBe('Referred');
    expect(later.consents[0].termsVersion).toBe('v4.0');
  });
});
