import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { SEED_IDS, createDataSource, testing } from '@whitebank/base';
import type { ApplicationDto, DecisionDto, HistoryEntryDto, QueueRowDto } from '@whitebank/core';
import { createTestApp, itWithDb, resetSwitches, setSwitch, signIn, submitApplication } from '../../test-utils';

describe('S3 decision path with the real simulator switches', () => {
  let app: INestApplication;
  let ds: DataSource;
  let paolo: string;

  const get = (path: string, token = paolo) => request(app.getHttpServer()).get(path).set('Authorization', `Bearer ${token}`);
  const submit = async (applicantId = SEED_IDS.mariaApplicant, amount?: string): Promise<ApplicationDto> => {
    const res = await submitApplication(app, amount ? { applicantId, amount } : { applicantId });
    expect(res.status).toBe(201);
    return res.body as ApplicationDto;
  };
  const history = async (id: string) => (await get(`/applications/${id}/history`)).body as HistoryEntryDto[];
  const decision = async (id: string) => (await get(`/applications/${id}/decision`)).body as DecisionDto;
  const checks = (id: string, kind: string) =>
    ds.query(`SELECT result, raw FROM check_results WHERE application_id = $1 AND kind = $2`, [id, kind]) as Promise<{ result: Record<string, unknown>; raw: unknown }[]>;

  beforeAll(async () => {
    if (!process.env.DATABASE_URL) return;
    ds = createDataSource(process.env.DATABASE_URL);
    await ds.initialize();
    await testing.resetAndSeed(ds);
    app = await createTestApp(process.env.DATABASE_URL);
    paolo = await signIn(app, 'paolo');
  });
  afterAll(async () => {
    await app?.close();
    if (ds?.isInitialized) await ds.destroy();
  });
  beforeEach(async () => {
    if (!app) return;
    await resetSwitches(app);
    // One open application per applicant and product, so each test starts from a clean set of cases.
    await ds.query(`TRUNCATE compliance_escalations, approvals, recommendations, booking_requests, case_history, decision_records, check_results, application_consents, applications RESTART IDENTITY CASCADE`);
  });

  itWithDb('AC-S3-01 a bureau outage answers 201, Referred, RF_BUREAU_UNAVAILABLE first, no score, grade or band', async () => {
    await setSwitch(app, 'bureau', 'outage');
    const dto = await submit();
    expect(dto.status).toBe('Referred');
    expect(dto.referral?.primaryTrigger).toBe('RF_BUREAU_UNAVAILABLE');
    const d = await decision(dto.id);
    expect([d.outcome, d.score, d.grade, d.band]).toEqual(['refer', null, null, null]);
    expect(d.reasonCodes[0].code).toBe('RF_BUREAU_UNAVAILABLE');
  });

  itWithDb('AC-S3-01 an amount above the limit is listed after the bureau trigger', async () => {
    await setSwitch(app, 'bureau', 'outage');
    const dto = await submit(SEED_IDS.mariaApplicant, '200000.00');
    expect(dto.referral?.triggers.map((t) => t.code)).toEqual(['RF_BUREAU_UNAVAILABLE', 'RF_AMOUNT_ABOVE_LIMIT']);
  });

  itWithDb('AC-S3-02 the history says referred, bureau unavailable, Submitted to Referred, 3 attempts, simulated', async () => {
    await setSwitch(app, 'bureau', 'outage');
    const dto = await submit();
    const last = (await history(dto.id)).at(-1)!;
    expect(last).toMatchObject({
      actorType: 'system',
      fromStatus: 'Submitted',
      toStatus: 'Referred',
      simulated: true,
      note: { attempts: 3, cause: 'outage', reason: 'bureau unavailable' },
    });
    expect(last.action).toMatch(/Referred.*bureau unavailable/);
  });

  itWithDb('AC-S3-03 the application survives the outage: readable by id, in the list, with consents and a Submitted entry', async () => {
    await setSwitch(app, 'bureau', 'outage');
    const dto = await submit();
    const one = (await get(`/applications/${dto.id}`)).body as ApplicationDto;
    expect(one.status).toBe('Referred');
    expect(one.consents).toHaveLength(3);
    const list = (await get('/applications')).body as ApplicationDto[];
    expect(list.map((a) => a.id)).toContain(dto.id);
    expect((await history(dto.id))[0]).toMatchObject({ action: 'Submitted', toStatus: 'Submitted' });
  });

  itWithDb('AC-S3-04 the decision record marks the bureau not consulted, keeps versions and replays with matchesStored', async () => {
    await setSwitch(app, 'bureau', 'outage');
    const dto = await submit();
    const d = await decision(dto.id);
    expect(d).toMatchObject({ outcome: 'refer', score: null, simulated: true, ruleSetVersion: dto.ruleSetVersion });
    expect(d.scorecardVersion).toEqual(expect.any(String));
    expect(d.inputs).toMatchObject({ bureauConsulted: false, kycConsulted: true });
    const replay = await request(app.getHttpServer()).post(`/applications/${dto.id}/decision/replay`).set('Authorization', `Bearer ${paolo}`);
    expect(replay.body.matchesStored).toBe(true);
    const [b] = await checks(dto.id, 'bureau');
    expect(b.result).toMatchObject({ status: 'unavailable', cause: 'outage' });
  });

  itWithDb('AC-S3-05 a bureau timeout is Referred and the history shows 3 attempts', async () => {
    await setSwitch(app, 'bureau', 'timeout');
    const dto = await submit();
    expect(dto.status).toBe('Referred');
    expect(dto.referral?.primaryTrigger).toBe('RF_BUREAU_UNAVAILABLE');
    expect((await history(dto.id)).at(-1)?.note).toMatchObject({ attempts: 3, cause: 'timeout' });
  });

  itWithDb('AC-S3-06 a malformed bureau reply is 201, Referred, and the raw reply is stored with the check result', async () => {
    await setSwitch(app, 'bureau', 'malformed');
    const dto = await submit();
    expect(dto.status).toBe('Referred');
    const [b] = await checks(dto.id, 'bureau');
    expect(b.result).toMatchObject({ status: 'unavailable', cause: 'malformed' });
    expect(b.raw).toBe('not a bureau file');
  });

  itWithDb('AC-S3-07 an outage for 2 calls clears: Auto-approved at 742 with one retry entry per failed attempt', async () => {
    await setSwitch(app, 'bureau', 'outage', 2);
    const dto = await submit();
    expect(dto.status).toBe('Auto-approved');
    expect((await decision(dto.id)).score).toBe(742);
    const retries = (await history(dto.id)).filter((e) => e.action === 'Retried bureau call');
    expect(retries.map((e) => e.note)).toEqual([{ attempt: 1, cause: 'outage' }, { attempt: 2, cause: 'outage' }]);
  });

  itWithDb('AC-S3-08 the outage referral is in the loan officer queue only; approver and loan ops cannot open it', async () => {
    await setSwitch(app, 'bureau', 'outage');
    const dto = await submit();
    const queue = (await get('/queues/referral')).body as QueueRowDto[];
    expect(queue.find((r) => r.applicationId === dto.id)?.primaryTrigger).toBe('RF_BUREAU_UNAVAILABLE');
    const rina = await signIn(app, 'rina');
    const marco = await signIn(app, 'marco');
    expect((await get('/queues/approval', rina)).body.map((r: QueueRowDto) => r.applicationId)).not.toContain(dto.id);
    expect((await get('/queues/referral', rina)).status).toBe(403);
    expect((await get(`/applications/${dto.id}`, rina)).status).toBe(403);
    expect((await get(`/applications/${dto.id}`, marco)).status).toBe(403);
  });

  itWithDb('AC-S3-09 a KYC outage is Referred with RF_KYC_UNAVAILABLE, never Auto-approved, and the score is kept', async () => {
    await setSwitch(app, 'kyc_aml', 'outage');
    const dto = await submit();
    expect(dto.status).toBe('Referred');
    expect(dto.referral?.primaryTrigger).toBe('RF_KYC_UNAVAILABLE');
    const d = await decision(dto.id);
    expect(d.score).toBe(742);
    expect(d.inputs).toMatchObject({ bureauConsulted: true, kycConsulted: false });
  });

  itWithDb('AC-S3-09 both down lists the bureau trigger first and the KYC trigger second', async () => {
    await setSwitch(app, 'bureau', 'outage');
    await setSwitch(app, 'kyc_aml', 'outage');
    const dto = await submit();
    expect(dto.referral?.triggers.map((t) => t.code)).toEqual(['RF_BUREAU_UNAVAILABLE', 'RF_KYC_UNAVAILABLE']);
  });
});
