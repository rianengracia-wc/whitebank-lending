import { INestApplication } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { ApplicationEntity, ComplianceService, DecisionRecordEntity, SEED_IDS, TENANT_ID, TEST_PERSONAS, createDataSource, insertTestPersonas, testing } from '@whitebank/base';
import type { ComplianceDetailDto, ComplianceRowDto, DecisionDto } from '@whitebank/core';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { createTestApp, signIn } from '../test-utils';

const dbUrl = process.env.DATABASE_URL;
const itDb = testing.itWithDb;
const UNKNOWN = '00000000-0000-4000-8000-000000000000';

describe('Compliance queue and detail over HTTP', () => {
  let app: INestApplication;
  let ds: DataSource;
  let diane: string;
  let escalatedId: string;
  let plainId: string;

  const get = (path: string, token: string) => request(app.getHttpServer()).get(path).set('Authorization', `Bearer ${token}`);

  beforeAll(async () => {
    if (!dbUrl) return;
    ds = createDataSource(dbUrl);
    await ds.initialize();
    await testing.resetAndSeed(ds);
    await insertTestPersonas(ds);
    escalatedId = await testing.createApplicationInStatus(ds, { status: 'Declined', escalated: true });
    plainId = await testing.createApplicationInStatus(ds, { status: 'Declined' });
    app = await createTestApp(dbUrl);
    diane = await signIn(app, 'diane');
  });
  afterAll(async () => {
    await app?.close();
    if (ds?.isInitialized) await ds.destroy();
  });

  itDb('AC-S3-19 Diane sees the escalated case in the queue and its sanctions detail', async () => {
    const queue = await get('/queues/compliance', diane);
    expect(queue.status).toBe(200);
    const rows = queue.body as ComplianceRowDto[];
    expect(rows.map((r) => r.applicationId)).toEqual([escalatedId]);
    expect(rows[0]).toMatchObject({ applicantName: 'Maria Santos', amount: '150000.00', tenorMonths: 24 });
    const detail = await get(`/applications/${escalatedId}/compliance`, diane);
    expect(detail.status).toBe(200);
    const d = detail.body as ComplianceDetailDto;
    expect(d).toMatchObject({ applicationId: escalatedId, reasonCode: 'KO_SANCTIONS', simulated: true });
    expect(d.staffText).toEqual(expect.any(String));
    expect(d.staffText.length).toBeGreaterThan(0);
    // The fixture stores no check row, so the screening is null; the service test of the real flow fills it.
    expect(d.screening).toEqual({ result: null, raw: null });
  });

  itDb('AC-S3-19 the five other roles get 403 on the queue and the detail', async () => {
    for (const user of ['paolo', 'rina', 'marco', 'ella', 'demo'] as const) {
      const token = await signIn(app, user);
      expect((await get('/queues/compliance', token)).status).toBe(403);
      expect((await get(`/applications/${escalatedId}/compliance`, token)).status).toBe(403);
    }
  });

  itDb('AC-S3-19 a case that is not escalated answers 403 and an unknown or malformed id 404', async () => {
    const notEscalated = await get(`/applications/${plainId}/compliance`, diane);
    expect(notEscalated.status).toBe(403);
    expect(JSON.stringify(notEscalated.body)).toContain('This case has not been escalated to Compliance.');
    expect((await get(`/applications/${UNKNOWN}/compliance`, diane)).status).toBe(404);
    expect((await get('/applications/not-a-uuid/compliance', diane)).status).toBe(404);
  });

  itDb('AC-S3-20 the decision record of an escalated case is complete and replay matches the stored record', async () => {
    // The fixture's stored inputs are too thin to replay, so this case is decided for real (the sanctions persona through
    // the API) and escalated through the service, as DecisionService.record will do once it is wired.
    const applicantId = randomUUID();
    await ds.query(`INSERT INTO applicants (id, tenant_id, name, customer_id) VALUES ($1,$2,$3,$4)`, [applicantId, TENANT_ID, TEST_PERSONAS.sanctionsHit.name, TEST_PERSONAS.sanctionsHit.customerId]);
    const paolo = await signIn(app, 'paolo');
    const body = { applicantId, productId: SEED_IDS.product, amount: '150000.00', tenorMonths: 24, consents: ['credit_check', 'data_processing', 'terms'] };
    const created = await request(app.getHttpServer()).post('/applications').set('Authorization', `Bearer ${paolo}`).send(body);
    expect(created.body.status).toBe('Declined');
    const id = created.body.id as string;
    await ds.transaction(async (m) => {
      const a = await m.findOneByOrFail(ApplicationEntity, { id });
      const r = await m.findOneByOrFail(DecisionRecordEntity, { applicationId: id });
      await app.get(ComplianceService).escalate(m, a, r);
    });
    const res = await get(`/applications/${id}/decision`, diane);
    expect(res.status).toBe(200);
    const d = res.body as DecisionDto;
    expect(d).toMatchObject({ outcome: 'decline', score: null, simulated: true });
    expect(d.ruleSetVersion).toEqual(expect.any(String));
    expect(d.scorecardVersion).toEqual(expect.any(String));
    expect(d.reasonCodes.map((r) => r.code)).toEqual(['KO_SANCTIONS']);
    expect(d.ruleResults).toEqual(expect.arrayContaining([expect.objectContaining({ passed: false })]));
    expect(d.inputs).toMatchObject({ kycCleared: false });
    const replay = await request(app.getHttpServer()).post(`/applications/${id}/decision/replay`).set('Authorization', `Bearer ${diane}`);
    expect(replay.status).toBe(200);
    expect(replay.body.matchesStored).toBe(true);
    const detail = (await get(`/applications/${id}/compliance`, diane)).body as ComplianceDetailDto;
    expect(detail.screening.result).toMatchObject({ sanctionsHit: true });
    expect(detail.screening.raw).not.toBeNull();
  });
});
