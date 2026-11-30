import { isDeepStrictEqual } from 'node:util';
import { ConflictException, Inject, Injectable } from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import {
  BUREAU_PORT,
  CORE_PORT,
  KYC_AML_PORT,
  type BureauPort,
  type CorePort,
  PortUnavailableError,
  parseBureauResult,
  parseKycAmlResult,
  type BureauResult,
  type CustomerRecord,
  type KycAmlPort,
  type KycAmlResult,
} from '@whitebank/contracts';
import { offerExpiry } from '@whitebank/core';
import type {
  ApplicationStatus,
  DecisionDto,
  DecisionInputsSummaryDto,
  DecisionInputs,
  DecisionOutcome,
  DecisionResult,
  RuleSetConfig,
} from '@whitebank/core';
import {
  ApplicantEntity,
  ApplicationEntity,
  CheckResultEntity,
  DecisionRecordEntity,
  RuleSetVersionEntity,
} from '../../entities';
import { IntegrationService, type AttemptFailure } from '../../integration';
import { ComplianceService } from '../../compliance';
import { HISTORY_SERVICE, type IHistoryService } from '../../history';
import { raisedTriggersFor } from '../../income-verification/raised-triggers';
import { ageInYears, decide } from '../rules/decide';
import { tenantToday } from './dates';

export const OUTCOME_STATUS: Record<DecisionOutcome, ApplicationStatus> = {
  auto_approve: 'Auto-approved',
  refer: 'Referred',
  decline: 'Declined',
};

const OUTCOME_LABEL: Record<DecisionOutcome, string> = {
  auto_approve: 'Decided: auto-approved',
  refer: 'Decided: referred',
  decline: 'Decided: declined',
};

/** Staff summary of the stored snapshot. Tolerates snapshots that lack a part (a fixture row), never throws. */
function summarise(r: DecisionRecordEntity, applicantName: string): DecisionInputsSummaryDto {
  const i = (r.inputs ?? {}) as Partial<DecisionInputs>;
  const asOf = i.asOf ?? r.createdAt.toISOString();
  return {
    applicantName,
    age: i.customer?.dateOfBirth ? ageInYears(i.customer.dateOfBirth, asOf) : 0,
    monthlyIncome: i.customer?.monthlyIncome ?? '0.00',
    employmentYears: i.customer?.employmentYears ?? 0,
    bureau: {
      file: i.bureau?.file ?? 'none',
      monthlyObligations: i.bureau?.monthlyObligations ?? '0.00',
      delinquencies12m: i.bureau?.delinquencies12m ?? 0,
      creditHistoryYears: i.bureau?.creditHistoryYears ?? 0,
      existingDefault: i.bureau?.existingDefault ?? false,
    },
    kycCleared: !(i.kyc?.sanctionsHit ?? false),
    bureauConsulted: i.bureau !== null,
    kycConsulted: i.kyc !== null,
  };
}

export const toDecisionDto = (r: DecisionRecordEntity, applicantName = ''): DecisionDto => ({
  id: r.id,
  applicationId: r.applicationId,
  ruleSetVersion: r.ruleSetVersion,
  scorecardVersion: r.scorecardVersion,
  outcome: r.outcome as DecisionOutcome,
  score: r.score,
  grade: r.grade,
  band: r.band as DecisionDto['band'],
  ruleResults: r.ruleResults as DecisionDto['ruleResults'],
  factorPoints: (r.factorPoints ?? []) as DecisionDto['factorPoints'],
  reasonCodes: r.reasonCodes as DecisionDto['reasonCodes'],
  inputs: summarise(r, applicantName),
  simulated: r.simulated,
  createdAt: r.createdAt.toISOString(),
});

/** Same score, grade, band, outcome, rule results, points and reason codes as the stored record. */
export function matchesRecord(result: DecisionResult, r: DecisionRecordEntity): boolean {
  const same = isDeepStrictEqual; // jsonb does not keep key order, so no string compare
  return (
    result.outcome === r.outcome &&
    result.score === r.score &&
    result.grade === r.grade &&
    result.band === r.band &&
    same(result.ruleResults, r.ruleResults) &&
    same(result.factorPoints, r.factorPoints ?? []) &&
    same(result.reasonCodes, r.reasonCodes)
  );
}

/** What one outside service gave: a reply, or why not (and every failed attempt on the way). */
export interface Consulted<T> {
  reply: T | null;
  unavailable: PortUnavailableError | null;
  failedAttempts: AttemptFailure[];
}
export interface Gathered {
  customer: CustomerRecord;
  bureau: Consulted<BureauResult>;
  kyc: Consulted<KycAmlResult>;
}

/** Gathers inputs through the ports, runs `decide` under a pinned rule set and records the outcome (ADR-005). */
@Injectable()
export class DecisionService {
  constructor(
    @Inject(CORE_PORT) private readonly core: CorePort,
    @Inject(BUREAU_PORT) private readonly bureau: BureauPort,
    @Inject(KYC_AML_PORT) private readonly kyc: KycAmlPort,
    @Inject(HISTORY_SERVICE) private readonly history: IHistoryService,
    @Inject(DataSource) private readonly dataSource: DataSource,
    private readonly integration: IntegrationService,
    private readonly compliance: ComplianceService,
  ) {}

  /**
   * Step 1 of a decision, outside any transaction (design D3): asks the core, the bureau and KYC/AML through the
   * integration helper. A bureau or KYC/AML that stays unavailable (outage, timeout, malformed) is marked not consulted;
   * a core customer lookup failure is not an outage case and propagates as an unexpected error.
   */
  async gather(app: ApplicationEntity): Promise<Gathered> {
    const applicant = await this.dataSource.manager.findOneByOrFail(ApplicantEntity, { id: app.applicantId });
    const customer = await this.integration.call<CustomerRecord | null>('core',() => this.core.getCustomer(applicant.customerId));
    if (!customer) throw new Error('The core has no customer for this applicant');
    const bureau = await this.consult('bureau', () => this.bureau.pull(customer.customerId), parseBureauResult);
    const kyc = await this.consult('kyc_aml', () => this.kyc.screen(customer.customerId), parseKycAmlResult);
    return { customer, bureau, kyc };
  }

  private async consult<T>(port: 'bureau' | 'kyc_aml', fn: () => Promise<unknown>, validate: (r: unknown) => T): Promise<Consulted<T>> {
    const failedAttempts: AttemptFailure[] = [];
    try {
      const reply = await this.integration.call(port, fn, validate, (f) => failedAttempts.push(f));
      return { reply, unavailable: null, failedAttempts };
    } catch (e) {
      if (e instanceof PortUnavailableError) return { reply: null, unavailable: e, failedAttempts };
      throw e;
    }
  }

  /** The one-call shape kept for callers that already hold a transaction (S1, S2 tests): gather, then record. */
  async decide(
    m: EntityManager,
    app: ApplicationEntity,
    ruleSet: RuleSetVersionEntity,
  ): Promise<{ status: ApplicationStatus; record: DecisionRecordEntity }> {
    return this.record(m, app, ruleSet, await this.gather(app));
  }

  /**
   * Step 2, on the caller's transaction: locks the application, checks it is still Submitted, stores the check results
   * (also for an unavailable or malformed service), the decision record, the status and the system history entries.
   * The rule set is the one pinned to the application, not necessarily the latest.
   */
  async record(
    m: EntityManager,
    app: ApplicationEntity,
    ruleSet: RuleSetVersionEntity,
    gathered: Gathered,
  ): Promise<{ status: ApplicationStatus; record: DecisionRecordEntity }> {
    const config = ruleSet.config as RuleSetConfig;
    const locked = await m.findOne(ApplicationEntity, { where: { id: app.id }, lock: { mode: 'pessimistic_write' } });
    if (!locked || locked.status !== 'Submitted') throw new ConflictException('This application has already been decided.');
    const { customer, bureau, kyc } = gathered;

    const check = (kind: string, result: unknown, raw: unknown) =>
      m.insert(CheckResultEntity, { tenantId: app.tenantId, applicationId: app.id, kind, result: result as object, raw: raw as object, simulated: true });
    const unavailable = (e: PortUnavailableError) => check(e.port, { status: 'unavailable', cause: e.cause }, e.raw ?? { error: e.cause });
    if (bureau.reply) await check('bureau', { file: bureau.reply.file, existingDefault: bureau.reply.existingDefault, delinquencies12m: bureau.reply.delinquencies12m }, bureau.reply.raw);
    else await unavailable(bureau.unavailable!);
    if (kyc.reply) await check('kyc_aml', { kyc: kyc.reply.kyc, sanctionsHit: kyc.reply.sanctionsHit, fraud: kyc.reply.fraud }, kyc.reply.raw);
    else await unavailable(kyc.unavailable!);

    const inputs: DecisionInputs = {
      application: { amount: app.amount, tenorMonths: app.tenorMonths },
      customer: { dateOfBirth: customer.dateOfBirth, monthlyIncome: customer.monthlyIncome, employmentYears: customer.employmentYears },
      bureau: bureau.reply
        ? {
            file: bureau.reply.file,
            monthlyObligations: bureau.reply.monthlyObligations,
            existingDefault: bureau.reply.existingDefault,
            delinquencies12m: bureau.reply.delinquencies12m,
            creditHistoryYears: bureau.reply.creditHistoryYears,
          }
        : null,
      kyc: kyc.reply ? { sanctionsHit: kyc.reply.sanctionsHit, ...(kyc.reply.relatedParty ? { relatedParty: true } : {}) } : null,
      asOf: await tenantToday(m),
    };
    const result = decide(inputs, config);

    const inserted = await m.save(
      DecisionRecordEntity,
      m.create(DecisionRecordEntity, {
        tenantId: app.tenantId,
        applicationId: app.id,
        ruleSetVersion: config.version,
        scorecardVersion: config.scorecardVersion,
        inputs,
        ruleResults: result.ruleResults,
        score: result.score,
        grade: result.grade,
        band: result.band,
        factorPoints: result.factorPoints,
        reasonCodes: result.reasonCodes,
        outcome: result.outcome,
        simulated: true,
      }),
    );
    const record = await m.findOneByOrFail(DecisionRecordEntity, { id: inserted.id });

    const status = OUTCOME_STATUS[result.outcome];
    // An auto-approved application is offered exactly what was requested (design D2); the request itself is never updated.
    const offer = result.outcome === 'auto_approve' ? { offeredAmount: app.amount, offeredTenorMonths: app.tenorMonths, offerExpiresAt: offerExpiry(config, new Date()) } : {};
    await m.update(ApplicationEntity, { id: app.id }, { status, updatedAt: new Date(), ...offer });
    const base = { tenantId: app.tenantId, applicationId: app.id, actor: { type: 'system', name: 'system' } as const, simulated: true };
    // One entry per failed attempt of a service that answered in the end (AC-S3-07); one that never answered is in the decision entry.
    for (const [label, c] of [['bureau', bureau], ['KYC/AML', kyc]] as const) {
      if (!c.reply) continue;
      for (const f of c.failedAttempts) {
        await this.history.append(m, { ...base, action: `Retried ${label} call`, fromStatus: 'Submitted', toStatus: 'Submitted', note: { attempt: f.attempt, cause: f.cause } });
      }
    }
    const note = { outcome: result.outcome, score: result.score, grade: result.grade, reasonCodes: result.reasonCodes.map((c) => c.code) };
    const down = ([['bureau', 'bureau unavailable', bureau], ['kyc_aml', 'KYC/AML unavailable', kyc]] as const).filter(([, , c]) => c.unavailable);
    if (result.outcome === 'refer' && down.length > 0) {
      const [, reason, first] = down[0];
      await this.history.append(m, {
        ...base,
        action: `Referred: ${down.map((d) => d[1]).join(' and ')}`,
        fromStatus: 'Submitted',
        toStatus: status,
        note: {
          ...note,
          attempts: first.unavailable!.attempts,
          cause: first.unavailable!.cause,
          reason,
          unavailable: down.map(([port, , c]) => ({ port, attempts: c.unavailable!.attempts, cause: c.unavailable!.cause })),
        },
      });
    } else {
      await this.history.append(m, { ...base, action: OUTCOME_LABEL[result.outcome], fromStatus: 'Submitted', toStatus: status, note });
    }
    // A sanctions decline is escalated to Compliance in the same transaction (AC-S3-18); other declines are not.
    if (status === 'Declined' && result.reasonCodes.some((c) => c.code === 'KO_SANCTIONS')) await this.compliance.escalate(m, app, record);
    return { status, record };
  }

  getRecord(applicationId: string): Promise<DecisionRecordEntity | null> {
    return this.dataSource.getRepository(DecisionRecordEntity).findOneBy({ applicationId });
  }

  /** The stored decision as a staff DTO, with the applicant's name; null when there is no decision yet. */
  async getDto(applicationId: string): Promise<DecisionDto | null> {
    const record = await this.getRecord(applicationId);
    if (!record) return null;
    const dto = toDecisionDto(record, await this.applicantName(applicationId));
    const raised = (await raisedTriggersFor(this.dataSource.manager, [applicationId])).get(applicationId);
    return raised?.length ? { ...dto, raisedTriggers: raised } : dto;
  }

  private async applicantName(applicationId: string): Promise<string> {
    const rows: { name: string }[] = await this.dataSource.query(
      `SELECT ap.name FROM applicants ap JOIN applications a ON a.applicant_id = ap.id WHERE a.id = $1`,
      [applicationId],
    );
    return rows[0]?.name ?? '';
  }

  /** Recomputes from the stored inputs and the stored rule set version; writes nothing (AC-F1-16). */
  async replay(applicationId: string): Promise<(DecisionDto & { matchesStored: boolean }) | null> {
    const record = await this.getRecord(applicationId);
    if (!record) return null;
    const rows: { config: RuleSetConfig }[] = await this.dataSource.query(
      `SELECT rv.config FROM ruleset_versions rv JOIN applications a ON a.product_id = rv.product_id AND a.tenant_id = rv.tenant_id
       WHERE a.id = $1 AND rv.version = $2`,
      [applicationId, record.ruleSetVersion],
    );
    if (!rows[0]) throw new ConflictException('The rule set version used for this decision is no longer available, so it cannot be replayed.');
    const result = decide(record.inputs as DecisionInputs, rows[0].config);
    return { ...toDecisionDto(record, await this.applicantName(applicationId)), ...result, matchesStored: matchesRecord(result, record) };
  }
}
