import { DataSource } from 'typeorm';
import type { ApplicationStatus, AuthUser } from '@whitebank/core';
import { createDataSource } from '../data-source';
import { DecisionService } from '../decisioning/service/decision.service';
import { DocumentStoredHooks, DocumentsService, type DocumentStoredEvent } from '../documents';
import { DatabaseDocumentStorage } from '../documents/storage';
import { ApplicationEntity, CaseHistoryEntity, IncomeCheckEntity } from '../entities';
import { HistoryService } from '../history/history.service';
import { IntegrationService } from '../integration';
import { ReferralService } from '../referral/referral.service';
import { SEED_IDS } from '../seed-data';
import { SimulatedOcr } from '../simulators/ocr.adapter';
import { SimulatorSwitches } from '../simulators/switches';
import { SimulatedVirusScan } from '../simulators/virus-scan.adapter';
import * as testing from '../test-support';
import type { ApplicationsService } from '../applications/applications.service';
import { IncomeVerificationService } from './income-verification.service';

const PAOLO: AuthUser = { id: SEED_IDS.paolo, username: 'paolo', role: 'loan_officer' };
// Maria declares 90,000.00; the simulated OCR reads the first MONTHLY-INCOME line of the file.
const file = (figure: string | null) => Buffer.from(`%PDF-1.4\n${figure ? `MONTHLY-INCOME: ${figure}\n` : 'nothing here\n'}`);
const upload = (content: Buffer, documentType: 'proof_of_income' | 'valid_id' = 'proof_of_income') => ({ documentType, fileName: 'payslip.pdf', contentBase64: content.toString('base64') });

describe('IncomeVerificationService (LND-DOC-002, AC-S5B)', () => {
  let ds: DataSource;
  let switches: SimulatorSwitches;
  let docs: DocumentsService;
  let verify: IncomeVerificationService;
  let events: DocumentStoredEvent[];
  let appId: string;

  beforeAll(async () => {
    if (!process.env.DATABASE_URL) return;
    ds = createDataSource(process.env.DATABASE_URL);
    await ds.initialize();
  });
  afterAll(async () => {
    if (ds?.isInitialized) await ds.destroy();
  });

  const setUp = async (status: ApplicationStatus) => {
    await testing.resetAndSeed(ds);
    appId = await testing.createApplicationInStatus(ds, { status: status as Exclude<ApplicationStatus, 'Booked'> });
    events = [];
    switches = new SimulatorSwitches();
    const integration = new IntegrationService({ timeoutMs: 2000, maxAttempts: 1, backoffMs: 0 });
    const storage = new DatabaseDocumentStorage(ds);
    const history = new HistoryService(ds.getRepository(CaseHistoryEntity));
    const hooks = new DocumentStoredHooks();
    verify = new IncomeVerificationService(ds, new SimulatedOcr(switches), storage, history, integration);
    hooks.register((e) => void events.push(e));
    hooks.register((e) => verify.handle(e));
    const scan = new SimulatedVirusScan(switches);
    docs = new DocumentsService(ds, { scan: (b) => scan.scan(b) }, storage, history, { canSee: async () => true } as unknown as ApplicationsService, integration, hooks);
  };
  const entries = (action?: string) => ds.manager.find(CaseHistoryEntity, { where: action ? { applicationId: appId, action } : { applicationId: appId } });
  const status = async () => (await ds.manager.findOneByOrFail(ApplicationEntity, { id: appId })).status;
  const checks = () => ds.manager.find(IncomeCheckEntity, { where: { applicationId: appId } });

  testing.itWithDb('AC-S5B-01: a matching figure is recorded and the case keeps its status', async () => {
    await setUp('Auto-approved');
    await docs.upload(PAOLO, appId, upload(file('88,000')));
    const [c] = await checks();
    expect(c).toMatchObject({ outcome: 'matches', statedMonthlyIncome: '88000.00', declaredMonthlyIncome: '90000.00', difference: '-2000.00', tolerancePercent: 10, simulated: true });
    expect(await status()).toBe('Auto-approved');
    const [e] = await entries('income_check_matched');
    expect(e).toMatchObject({ fromStatus: 'Auto-approved', toStatus: 'Auto-approved', note: { documentType: 'proof_of_income', version: 1 }, simulated: true, actorType: 'system' });
  });

  testing.itWithDb('AC-S5B-02: a mismatch refers an Auto-approved case with one history entry', async () => {
    await setUp('Auto-approved');
    await docs.upload(PAOLO, appId, upload(file('150000')));
    expect((await checks())[0]).toMatchObject({ outcome: 'mismatch', difference: '60000.00' });
    expect(await status()).toBe('Referred');
    const mismatch = await entries('income_check_mismatch');
    expect(mismatch).toHaveLength(1);
    expect(mismatch[0]).toMatchObject({ fromStatus: 'Auto-approved', toStatus: 'Referred', note: { documentType: 'proof_of_income', version: 1 } });
    expect(JSON.stringify(mismatch[0].note)).not.toMatch(/150000|payslip/);
  });

  testing.itWithDb('AC-S5B-03: a mismatch leaves a Referred case in its status', async () => {
    await setUp('Referred');
    await docs.upload(PAOLO, appId, upload(file('150000')));
    expect(await status()).toBe('Referred');
    expect((await entries('income_check_mismatch'))[0]).toMatchObject({ fromStatus: 'Referred', toStatus: 'Referred' });
  });

  testing.itWithDb('AC-S5B-04: an unreadable file is not_read and a document of another type is ignored', async () => {
    await setUp('Auto-approved');
    await docs.upload(PAOLO, appId, upload(file(null)));
    await docs.upload(PAOLO, appId, upload(file('150000'), 'valid_id'));
    expect(await checks()).toHaveLength(1);
    expect((await checks())[0]).toMatchObject({ outcome: 'not_read', statedMonthlyIncome: null, difference: null });
    expect(await status()).toBe('Auto-approved');
    expect(await entries('income_check_not_read')).toHaveLength(1);
  });

  testing.itWithDb('AC-S5B-05: an OCR outage is recorded as unavailable and the upload still succeeds', async () => {
    await setUp('Auto-approved');
    switches.set('ocr', 'outage');
    const dto = await docs.upload(PAOLO, appId, upload(file('150000')));
    expect(dto.version).toBe(1);
    expect((await checks())[0]).toMatchObject({ outcome: 'unavailable', statedMonthlyIncome: null, difference: null });
    expect(await status()).toBe('Auto-approved');
    expect(await entries('income_check_unavailable')).toHaveLength(1);
  });

  testing.itWithDb('AC-S5B-06: replaying the hook for a version adds no second check and no second entry', async () => {
    await setUp('Auto-approved');
    await docs.upload(PAOLO, appId, upload(file('150000')));
    await verify.handle(events[0]);
    await verify.handle(events[0]);
    expect(await checks()).toHaveLength(1);
    expect(await entries('income_check_mismatch')).toHaveLength(1);
  });

  testing.itWithDb('AC-S5B-07: the documents view shows incomeCheck on proof of income only', async () => {
    await setUp('Auto-approved');
    await docs.upload(PAOLO, appId, upload(file('88000')));
    await docs.upload(PAOLO, appId, upload(file('88000'), 'valid_id'));
    const view = await docs.view(PAOLO, appId);
    const versions = [...view.required, ...view.additional].flatMap((g) => g.versions);
    const poi = versions.find((v) => v.documentType === 'proof_of_income')!;
    const id = versions.find((v) => v.documentType === 'valid_id')!;
    expect(poi.incomeCheck).toMatchObject({ outcome: 'matches', statedMonthlyIncome: '88000.00', declaredMonthlyIncome: '90000.00', difference: '-2000.00', tolerancePercent: 10, simulated: true });
    expect(new Date(poi.incomeCheck!.checkedAt).toISOString()).toBe(poi.incomeCheck!.checkedAt);
    expect('incomeCheck' in id).toBe(false);
  });

  testing.itWithDb('AC-S5B-09: the decision shows raisedTriggers only after a mismatch, and the queue falls back to it', async () => {
    await setUp('Auto-approved');
    const decisions = new DecisionService(null as never, null as never, null as never, null as never, ds, null as never, null as never);
    const referrals = new ReferralService(ds, { expireDue: async () => undefined } as never);
    expect(Object.keys((await decisions.getDto(appId))!)).not.toContain('raisedTriggers');
    await docs.upload(PAOLO, appId, upload(file('150000')));
    const dto = await decisions.getDto(appId);
    expect(dto?.raisedTriggers?.map((t) => t.code)).toEqual(['RF_INCOME_MISMATCH']);
    expect(dto?.reasonCodes.some((c) => c.code === 'RF_INCOME_MISMATCH')).toBe(false);
    const row = (await referrals.referralQueue(PAOLO)).find((r) => r.applicationId === appId);
    expect(row?.primaryTrigger).toBe('RF_INCOME_MISMATCH');
  });

  testing.itWithDb('AC-S5B-09: a decision RF_ code stays the primary trigger of the queue row', async () => {
    await setUp('Referred');
    await docs.upload(PAOLO, appId, upload(file('150000')));
    const row = (await new ReferralService(ds, { expireDue: async () => undefined } as never).referralQueue(PAOLO)).find((r) => r.applicationId === appId);
    expect(row?.primaryTrigger).toBe('RF_THIN_FILE');
  });

});
