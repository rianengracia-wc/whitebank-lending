import { DataSource } from 'typeorm';
import { ApplicationEntity, CaseHistoryEntity, CheckResultEntity, ComplianceEscalationEntity, DecisionRecordEntity } from '../entities';
import { TENANT_ID } from '../seed-data';
import { createDataSource } from '../data-source';
import { HistoryService } from '../history/history.service';
import * as testing from '../test-support';
import { ComplianceService } from './compliance.service';

describe('ComplianceService', () => {
  let ds: DataSource;
  let service: ComplianceService;

  beforeAll(async () => {
    if (!process.env.DATABASE_URL) return;
    ds = createDataSource(process.env.DATABASE_URL);
    await ds.initialize();
    await testing.resetAndSeed(ds);
    service = new ComplianceService(ds, new HistoryService(ds.getRepository(CaseHistoryEntity)));
  });
  afterAll(async () => {
    if (ds?.isInitialized) await ds.destroy();
  });

  /** A declined case with a stored KYC/AML check but no escalation yet, and its decision record. */
  async function declinedCase() {
    const id = await testing.createApplicationInStatus(ds, { status: 'Declined' });
    await ds.manager.insert(CheckResultEntity, {
      tenantId: TENANT_ID,
      applicationId: id,
      kind: 'kyc_aml',
      result: { kyc: 'pass', sanctionsHit: true, fraud: false },
      raw: { simulated: true },
      simulated: true,
    });
    const app = await ds.manager.findOneByOrFail(ApplicationEntity, { id });
    const record = await ds.manager.findOneByOrFail(DecisionRecordEntity, { applicationId: id });
    return { id, app, record };
  }

  testing.itWithDb('AC-S3-16 escalate stores the row with the rule and the check result, and the history entry', async () => {
    const { id, app, record } = await declinedCase();
    await ds.transaction((m) => service.escalate(m, app, record));
    const row = await ds.manager.findOneByOrFail(ComplianceEscalationEntity, { applicationId: id });
    expect(row).toMatchObject({ reasonCode: 'KO_SANCTIONS', decisionRecordId: record.id });
    expect(row.detail).toEqual({ rule: 'sanctions', screening: { kyc: 'pass', sanctionsHit: true, fraud: false } });
    const entries = await new HistoryService(ds.getRepository(CaseHistoryEntity)).list(id);
    expect(entries[entries.length - 1]).toMatchObject({
      action: 'Escalated to Compliance',
      actorType: 'system',
      fromStatus: 'Declined',
      toStatus: 'Declined',
      note: { reasonCode: 'KO_SANCTIONS' },
      simulated: true,
    });
  });

  testing.itWithDb('AC-S3-16 a second escalation of the same application fails on the unique key and leaves one row', async () => {
    const { id, app, record } = await declinedCase();
    await ds.transaction((m) => service.escalate(m, app, record));
    await expect(ds.transaction((m) => service.escalate(m, app, record))).rejects.toMatchObject({ driverError: { code: '23505' } });
    expect(await ds.manager.countBy(ComplianceEscalationEntity, { applicationId: id })).toBe(1);
  });

  testing.itWithDb('AC-S3-16 the escalation row cannot be updated or deleted', async () => {
    const id = await testing.createApplicationInStatus(ds, { status: 'Declined', escalated: true });
    await expect(ds.query(`UPDATE compliance_escalations SET reason_code = 'X' WHERE application_id = $1`, [id])).rejects.toThrow();
    await expect(ds.query(`DELETE FROM compliance_escalations WHERE application_id = $1`, [id])).rejects.toThrow();
    expect(await ds.manager.countBy(ComplianceEscalationEntity, { applicationId: id })).toBe(1);
  });

  testing.itWithDb('AC-S3-18 assertWritable answers 409 for an escalated case and passes for any other', async () => {
    const escalated = await testing.createApplicationInStatus(ds, { status: 'Declined', escalated: true });
    const plain = await testing.createApplicationInStatus(ds, { status: 'Declined' });
    await expect(service.assertWritable(ds.manager, escalated)).rejects.toMatchObject({
      status: 409,
      message: 'This case is under Compliance review and is read-only.',
    });
    await expect(service.assertWritable(ds.manager, plain)).resolves.toBeUndefined();
  });
});
