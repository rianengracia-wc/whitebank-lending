import { DataSource } from 'typeorm';
import { PortMalformedError, PortUnavailableError, type BureauPort, type CorePort, type KycAmlPort, type PortFailureCause } from '@whitebank/contracts';
import { createDataSource } from '../../data-source';
import { ApplicationEntity, CaseHistoryEntity, CheckResultEntity, RuleSetVersionEntity } from '../../entities';
import { HistoryService } from '../../history/history.service';
import type { AttemptFailure, IntegrationService } from '../../integration';
import { SEED_IDS } from '../../seed-data';
import { SimulatedBureau, SimulatedCore, SimulatedKycAml } from '../../simulators/adapters';
import { ComplianceService } from '../../compliance';
import { SimulatorSwitches } from '../../simulators/switches';
import * as testing from '../../test-support';
import { DecisionService, toDecisionDto } from './decision.service';

/** Stands in for the real helper (task 2.1): `attempts` failures per the given causes, then the reply or an unavailable error. */
class FakeIntegration {
  readonly settings = { timeoutMs: 50, maxAttempts: 3, backoffMs: 0 };
  async call<T>(port: 'bureau' | 'kyc_aml' | 'core', fn: () => Promise<unknown>, validate?: (r: unknown) => T, onFail?: (f: AttemptFailure) => void): Promise<T> {
    for (let attempt = 1; ; attempt++) {
      try {
        const reply = await fn();
        return validate ? validate(reply) : (reply as T);
      } catch (e) {
        if (e instanceof PortMalformedError) throw new PortUnavailableError(port, 'malformed', attempt, e.raw);
        if (port === 'core') throw e;
        const cause: PortFailureCause = 'outage';
        onFail?.({ attempt, cause });
        if (attempt >= this.settings.maxAttempts) throw new PortUnavailableError(port, cause, attempt);
      }
    }
  }
}

describe('DecisionService gather and record', () => {
  let ds: DataSource;
  let history: HistoryService;

  const service = (over: { bureau?: BureauPort; kyc?: KycAmlPort; core?: CorePort } = {}) =>
    new DecisionService(
      over.core ?? new SimulatedCore(ds, new SimulatorSwitches()),
      over.bureau ?? new SimulatedBureau(new SimulatorSwitches()),
      over.kyc ?? new SimulatedKycAml(new SimulatorSwitches()),
      history,
      ds,
      new FakeIntegration() as unknown as IntegrationService,
      new ComplianceService(ds, history),
    );
  const submitted = (applicantId?: string, amount?: string) => testing.createApplicationInStatus(ds, { status: 'Submitted', applicantId, amount });
  const decideVia = async (svc: DecisionService, id: string, ruleSetId = SEED_IDS.ruleSetV1) => {
    const app = await ds.manager.findOneByOrFail(ApplicationEntity, { id });
    const rs = await ds.manager.findOneByOrFail(RuleSetVersionEntity, { id: ruleSetId });
    const gathered = await svc.gather(app);
    return ds.transaction((m) => svc.record(m, app, rs, gathered));
  };
  const down = (cause: 'outage' | 'malformed'): { pull: () => Promise<never> } => ({
    pull: () => (cause === 'outage' ? Promise.reject(new Error('down')) : Promise.resolve('banana' as never)),
  });

  beforeAll(async () => {
    if (!process.env.DATABASE_URL) return;
    ds = createDataSource(process.env.DATABASE_URL);
    await ds.initialize();
    await testing.resetAndSeed(ds);
    history = new HistoryService(ds.getRepository(CaseHistoryEntity));
  });
  afterAll(async () => {
    if (ds?.isInitialized) await ds.destroy();
  });

  testing.itWithDb('AC-S3-04 a bureau outage records a referral with the bureau not consulted, the versions and the simulated label', async () => {
    const id = await submitted(undefined, '150000.01');
    const { status, record } = await decideVia(service({ bureau: down('outage') }), id);
    expect(status).toBe('Referred');
    expect(record).toMatchObject({ outcome: 'refer', score: null, grade: null, band: null, ruleSetVersion: 'v1', simulated: true });
    expect(record.scorecardVersion).toEqual(expect.any(String));
    expect((record.inputs as { bureau: unknown }).bureau).toBeNull();
    expect((record.reasonCodes as { code: string }[]).map((c) => c.code)).toEqual(['RF_BUREAU_UNAVAILABLE', 'RF_AMOUNT_ABOVE_LIMIT']);
    expect(toDecisionDto(record, 'Maria').inputs).toMatchObject({ bureauConsulted: false, kycConsulted: true });
    const [b] = await ds.manager.findBy(CheckResultEntity, { applicationId: id, kind: 'bureau' });
    expect(b.result).toEqual({ status: 'unavailable', cause: 'outage' });
    expect(b.raw).toEqual({ error: 'outage' });
  });

  testing.itWithDb('AC-S3-02 the history says referred, bureau unavailable, with attempts, cause and the simulated label', async () => {
    const id = await submitted();
    await decideVia(service({ bureau: down('outage') }), id);
    const last = (await history.list(id)).at(-1)!;
    expect(last).toMatchObject({
      actorType: 'system',
      action: 'Referred: bureau unavailable',
      fromStatus: 'Submitted',
      toStatus: 'Referred',
      simulated: true,
      note: { attempts: 3, cause: 'outage', reason: 'bureau unavailable' },
    });
  });

  testing.itWithDb('AC-S3-02 a failed attempt that later succeeded gets one retry entry; the case is decided normally', async () => {
    let calls = 0;
    const flaky: BureauPort = { pull: (c) => (++calls < 3 ? Promise.reject(new Error('blip')) : new SimulatedBureau(new SimulatorSwitches()).pull(c)) };
    const id = await submitted();
    const { status } = await decideVia(service({ bureau: flaky }), id);
    expect(status).toBe('Auto-approved');
    const entries = (await history.list(id)).filter((e) => e.action === 'Retried bureau call');
    expect(entries.map((e) => e.note)).toEqual([{ attempt: 1, cause: 'outage' }, { attempt: 2, cause: 'outage' }]);
  });

  testing.itWithDb('AC-S3-06 a malformed bureau reply is stored as unavailable with the cause and the raw reply', async () => {
    const id = await submitted();
    const { status } = await decideVia(service({ bureau: down('malformed') as unknown as BureauPort }), id);
    expect(status).toBe('Referred');
    const [b] = await ds.manager.findBy(CheckResultEntity, { applicationId: id, kind: 'bureau' });
    expect(b.result).toEqual({ status: 'unavailable', cause: 'malformed' });
    expect(b.raw).toBe('banana');
  });

  testing.itWithDb('AC-S3-09 KYC down refers with RF_KYC_UNAVAILABLE and is stored as not consulted', async () => {
    const kyc = { screen: () => Promise.reject(new Error('down')) } as unknown as KycAmlPort;
    const id = await submitted();
    const { status, record } = await decideVia(service({ kyc }), id);
    expect(status).toBe('Referred');
    expect(record.score).toBe(742);
    expect((record.reasonCodes as { code: string }[])[0].code).toBe('RF_KYC_UNAVAILABLE');
    expect(toDecisionDto(record).inputs).toMatchObject({ bureauConsulted: true, kycConsulted: false });
    expect((await history.list(id)).at(-1)?.action).toBe('Referred: KYC/AML unavailable');
  });

  testing.itWithDb('AC-S3-03 record refuses an application that is no longer Submitted and writes nothing', async () => {
    const id = await submitted();
    const svc = service();
    await decideVia(svc, id);
    await expect(decideVia(svc, id)).rejects.toThrow(/already been decided/);
    expect(await ds.manager.countBy(CheckResultEntity, { applicationId: id, kind: 'bureau' })).toBe(1);
  });

  testing.itWithDb('AC-S3-03 a core customer lookup failure is not an outage case and propagates', async () => {
    const core = { getCustomer: () => Promise.reject(new Error('core down')) } as unknown as CorePort;
    const id = await submitted();
    await expect(decideVia(service({ core }), id)).rejects.toThrow('core down');
  });
});
