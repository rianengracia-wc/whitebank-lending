import { isDeepStrictEqual } from 'node:util';
import { ConflictException, Inject, Injectable } from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import {
  BUREAU_PORT,
  CORE_PORT,
  KYC_AML_PORT,
  type BureauPort,
  type CorePort,
  type KycAmlPort,
} from '@whitebank/contracts';
import type {
  ApplicationStatus,
  DecisionDto,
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
import { HISTORY_SERVICE, type IHistoryService } from '../../history';
import { decide } from '../rules';
import { manilaDate } from './dates';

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

export const toDecisionDto = (r: DecisionRecordEntity): DecisionDto => ({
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

/** Gathers inputs through the ports, runs `decide` under a pinned rule set and records the outcome (ADR-005). */
@Injectable()
export class DecisionService {
  constructor(
    @Inject(CORE_PORT) private readonly core: CorePort,
    @Inject(BUREAU_PORT) private readonly bureau: BureauPort,
    @Inject(KYC_AML_PORT) private readonly kyc: KycAmlPort,
    @Inject(HISTORY_SERVICE) private readonly history: IHistoryService,
    @Inject(DataSource) private readonly dataSource: DataSource,
  ) {}

  /**
   * Decides a Submitted application on the caller's transaction: check results, decision record, status and the
   * system history entry. The rule set is the one pinned to the application, not necessarily the latest.
   */
  async decide(
    m: EntityManager,
    app: ApplicationEntity,
    ruleSet: RuleSetVersionEntity,
  ): Promise<{ status: ApplicationStatus; record: DecisionRecordEntity }> {
    const config = ruleSet.config as RuleSetConfig;
    const applicant = await m.findOneByOrFail(ApplicantEntity, { id: app.applicantId });
    const customer = await this.core.getCustomer(applicant.customerId);
    if (!customer) throw new Error('The core has no customer for this applicant');
    const bureau = await this.bureau.pull(customer.customerId);
    const kyc = await this.kyc.screen(customer.customerId);

    const check = (kind: string, result: unknown, raw: unknown) =>
      m.insert(CheckResultEntity, { tenantId: app.tenantId, applicationId: app.id, kind, result: result as object, raw: raw as object, simulated: true });
    await check('bureau', { file: bureau.file, existingDefault: bureau.existingDefault, delinquencies12m: bureau.delinquencies12m }, bureau.raw);
    await check('kyc_aml', { kyc: kyc.kyc, sanctionsHit: kyc.sanctionsHit, fraud: kyc.fraud }, kyc.raw);

    const inputs: DecisionInputs = {
      application: { amount: app.amount, tenorMonths: app.tenorMonths },
      customer: { dateOfBirth: customer.dateOfBirth, monthlyIncome: customer.monthlyIncome, employmentYears: customer.employmentYears },
      bureau: {
        file: bureau.file,
        monthlyObligations: bureau.monthlyObligations,
        existingDefault: bureau.existingDefault,
        delinquencies12m: bureau.delinquencies12m,
        creditHistoryYears: bureau.creditHistoryYears,
      },
      kyc: { sanctionsHit: kyc.sanctionsHit },
      asOf: manilaDate(),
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
    await m.update(ApplicationEntity, { id: app.id }, { status, updatedAt: new Date() });
    await this.history.append(m, {
      tenantId: app.tenantId,
      applicationId: app.id,
      actor: { type: 'system', name: 'system' },
      action: OUTCOME_LABEL[result.outcome],
      fromStatus: 'Submitted',
      toStatus: status,
      note: { outcome: result.outcome, score: result.score, grade: result.grade, reasonCodes: result.reasonCodes.map((c) => c.code) },
      simulated: true,
    });
    return { status, record };
  }

  getRecord(applicationId: string): Promise<DecisionRecordEntity | null> {
    return this.dataSource.getRepository(DecisionRecordEntity).findOneBy({ applicationId });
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
    return { ...toDecisionDto(record), ...result, matchesStored: matchesRecord(result, record) };
  }
}
