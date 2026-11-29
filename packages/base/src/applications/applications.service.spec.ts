import { ConflictException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { PortUnavailableError, type BureauPort, type CorePort } from '@whitebank/contracts';
import { CONSENT_TYPES, ValidationFailedException, type AuthUser, type CreateApplicationRequest } from '@whitebank/core';
import { createDataSource } from '../data-source';
import { ApplicationEntity, CaseHistoryEntity } from '../entities';
import { DecisionService } from '../decisioning/service';
import { HistoryService } from '../history/history.service';
import type { IntegrationService } from '../integration';
import { SEED_IDS } from '../seed-data';
import { SimulatedBureau, SimulatedCore, SimulatedKycAml } from '../simulators/adapters';
import { ComplianceService } from '../compliance';
import { ExpiryService, systemClock } from '../closure';
import { SimulatorSwitches } from '../simulators/switches';
import * as testing from '../test-support';
import { ApplicationsService } from './applications.service';

/** Pass-through standing in for the integration helper: a failing call surfaces as the outage the real one would report. */
const integration = {
  call: async (port: 'bureau' | 'kyc_aml' | 'core', fn: () => Promise<unknown>, validate?: (r: unknown) => unknown) => {
    if (port === 'core') return fn();
    try {
      return validate ? validate(await fn()) : await fn();
    } catch {
      throw new PortUnavailableError(port, 'outage', 3);
    }
  },
} as unknown as IntegrationService;

const PAOLO: AuthUser = { id: SEED_IDS.paolo, username: 'paolo', role: 'loan_officer' };
const body = (over: Partial<CreateApplicationRequest> = {}): CreateApplicationRequest => ({
  applicantId: SEED_IDS.mariaApplicant,
  productId: SEED_IDS.product,
  amount: '100000.00',
  tenorMonths: 24,
  consents: [...CONSENT_TYPES],
  ...over,
});

describe('ApplicationsService.create in two steps', () => {
  let ds: DataSource;
  let history: HistoryService;

  const service = (over: { bureau?: BureauPort; core?: CorePort } = {}) =>
    new ApplicationsService(
      ds,
      history,
      new DecisionService(over.core ?? new SimulatedCore(ds, new SimulatorSwitches()), over.bureau ?? new SimulatedBureau(new SimulatorSwitches()), new SimulatedKycAml(new SimulatorSwitches()), history, ds, integration, new ComplianceService(ds, history)),
      new ExpiryService(ds, history, systemClock),
    );
  const count = () => ds.manager.count(ApplicationEntity);

  beforeAll(async () => {
    if (!process.env.DATABASE_URL) return;
    ds = createDataSource(process.env.DATABASE_URL);
    await ds.initialize();
    history = new HistoryService(ds.getRepository(CaseHistoryEntity));
  });
  afterAll(async () => {
    if (ds?.isInitialized) await ds.destroy();
  });
  beforeEach(async () => {
    if (ds) await testing.resetAndSeed(ds);
  });

  testing.itWithDb('AC-S3-03 a bureau outage still saves the application and it is Referred', async () => {
    const bureau: BureauPort = { pull: () => Promise.reject(new Error('down')) };
    const dto = await service({ bureau }).create(PAOLO, body());
    expect(dto.status).toBe('Referred');
    expect(dto.referral?.primaryTrigger).toBe('RF_BUREAU_UNAVAILABLE');
    expect(await count()).toBe(1);
  });

  testing.itWithDb('AC-S3-03 an unexpected failure in the decide step leaves Submitted and a resubmit is refused with 409', async () => {
    const core = { getCustomer: () => Promise.reject(new Error('boom')) } as unknown as CorePort;
    const svc = service({ core });
    await expect(svc.create(PAOLO, body())).rejects.toThrow('boom');
    const [saved] = await ds.manager.find(ApplicationEntity);
    expect(saved.status).toBe('Submitted');
    expect((await history.list(saved.id)).map((e) => e.action)).toEqual(['Submitted']);
    await expect(svc.create(PAOLO, body())).rejects.toBeInstanceOf(ConflictException);
    expect(await count()).toBe(1);
  });

  testing.itWithDb('AC-S3-03 a validation failure saves nothing', async () => {
    await expect(service().create(PAOLO, body({ amount: '1.00', consents: [] }))).rejects.toBeInstanceOf(ValidationFailedException);
    expect(await count()).toBe(0);
  });
});
