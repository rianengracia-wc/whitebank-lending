import { ComplianceService } from '../compliance';
import { ConsentsService } from '../consents/consents.service';
import { ConflictException, ForbiddenException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { DataSource, type EntityManager } from 'typeorm';
import { GENERIC_DECLINE_TEXT, Money, ValidationFailedException, can, formatMoney, offerExpiry } from '@whitebank/core';
import type { ApplicationDto, AuthUser, DeclineRequest, RuleSetConfig } from '@whitebank/core';
import { ApplicationsService } from '../applications';
import {
  ApplicationEntity,
  ApprovalEntity,
  DecisionRecordEntity,
  OverrideReasonCodeEntity,
  RecommendationEntity,
  RuleSetVersionEntity,
  UserEntity,
} from '../entities';
import { HISTORY_SERVICE, type IHistoryService } from '../history';
import { TenantSettingsService } from '../tenant-settings/tenant-settings.service';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * An approver's decision on a recommended case within her limit (LND-WF-004, ADR-003 R2 and R3). The limit comes from
 * the rule set pinned to the application. Above it the approval is refused with 403 and the case is Escalated in the
 * same transaction (committed before the refusal is thrown).
 */
@Injectable()
export class ApprovalsService {
  constructor(
    @Inject(DataSource) private readonly dataSource: DataSource,
    @Inject(HISTORY_SERVICE) private readonly history: IHistoryService,
    private readonly applications: ApplicationsService,
    private readonly tenant: TenantSettingsService,
    private readonly compliance: ComplianceService,
    private readonly consents: ConsentsService,
  ) {}

  async approve(id: string, user: AuthUser): Promise<ApplicationDto> {
    const escalation = await this.dataSource.transaction(async (m) => {
      const { app, rec, limit, config, record, name } = await this.open(m, id, user, true);
      await this.consents.assertNotRevoked(m, app);
      if (rec.decision === 'decline') throw new ConflictException('The recommendation is to decline, so it cannot be approved.');
      const amount = new Money(rec.decision === 'counter_offer' ? rec.amount! : app.amount).toFixed(2);
      const tenor = rec.decision === 'counter_offer' ? rec.tenorMonths! : app.tenorMonths;
      const base = { tenantId: app.tenantId, applicationId: id, decisionRecordId: record.id, approverId: user.id, amount, limitAmount: limit! };
      const actor = { type: 'user' as const, id: user.id, name };
      if (new Money(amount).gt(limit!)) {
        await m.insert(ApprovalEntity, { ...base, outcome: 'escalated' });
        await m.update(ApplicationEntity, { id }, { status: 'Escalated', updatedAt: new Date() });
        await this.history.append(m, {
          tenantId: app.tenantId,
          applicationId: id,
          actor,
          action: 'escalate',
          fromStatus: 'Recommended',
          toStatus: 'Escalated',
          note: { amount, limit, reason: 'amount above the approver authority limit' },
        });
        return { amount, limit: limit! };
      }
      await m.insert(ApprovalEntity, { ...base, outcome: 'approved' });
      await m.update(ApplicationEntity, { id }, { status: 'Approved', offeredAmount: amount, offeredTenorMonths: tenor, offerExpiresAt: offerExpiry(config, new Date()), updatedAt: new Date() });
      await this.history.append(m, {
        tenantId: app.tenantId,
        applicationId: id,
        actor,
        action: 'approve',
        fromStatus: 'Recommended',
        toStatus: 'Approved',
        note: { amount, tenorMonths: tenor, limit },
      });
      return null;
    });
    if (escalation) {
      const settings = await this.tenant.current();
      const fmt = (v: string) => formatMoney(v, settings);
      throw new ForbiddenException(
        `The amount ${fmt(escalation.amount)} is above your approval limit of ${fmt(escalation.limit)}. The case has been escalated.`,
      );
    }
    return this.applications.get(user, id);
  }

  async decline(id: string, body: DeclineRequest, user: AuthUser): Promise<ApplicationDto> {
    await this.dataSource.transaction(async (m) => {
      const { app, rec, limit, config, record, name } = await this.open(m, id, user, false);
      if (!(await m.existsBy(OverrideReasonCodeEntity, { code: body.reasonCode }))) {
        throw new ValidationFailedException([{ field: 'reasonCode', message: 'Unknown reason code' }]);
      }
      const amount = new Money(rec.decision === 'counter_offer' ? rec.amount! : app.amount).toFixed(2);
      const borrowerText = config.reasonCodes?.[body.reasonCode]?.borrowerText ?? GENERIC_DECLINE_TEXT;
      await m.insert(ApprovalEntity, {
        tenantId: app.tenantId,
        applicationId: id,
        decisionRecordId: record.id,
        outcome: 'declined',
        approverId: user.id,
        amount,
        limitAmount: limit ?? '0.00',
        reasonCode: body.reasonCode,
        rationale: body.rationale,
      });
      await m.update(ApplicationEntity, { id }, { status: 'Declined', updatedAt: new Date() });
      await this.history.append(m, {
        tenantId: app.tenantId,
        applicationId: id,
        actor: { type: 'user', id: user.id, name },
        action: 'decline',
        fromStatus: 'Recommended',
        toStatus: 'Declined',
        note: { reasonCode: body.reasonCode, rationale: body.rationale, borrowerText },
      });
    });
    return this.applications.get(user, id);
  }

  /** Locks the case and applies the shared rules: approver, Recommended, not the recommender, and (approve) a limit. */
  private async open(m: EntityManager, id: string, user: AuthUser, needsLimit: boolean) {
    if (!can(user.role, 'decide_referral')) throw new ForbiddenException('Only an approver can decide a referred case.');
    const app = UUID.test(id)
      ? await m.getRepository(ApplicationEntity).createQueryBuilder('a').setLock('pessimistic_write').where('a.id = :id', { id }).getOne()
      : null;
    if (!app) throw new NotFoundException('That application does not exist.');
    await this.compliance.assertWritable(m, id);
    if (app.status !== 'Recommended') throw new ConflictException('Only a recommended application can be decided.');
    const rec = await m.findOneBy(RecommendationEntity, { applicationId: id });
    if (!rec) throw new ConflictException('This application has no recommendation.');
    if (rec.authorId === user.id) throw new ForbiddenException('Maker and checker must be different people: you cannot decide your own recommendation.');
    const config = (await m.findOneByOrFail(RuleSetVersionEntity, { id: app.ruleSetVersionId })).config as RuleSetConfig;
    const limit = config.authorityLimits?.[user.id];
    if (needsLimit && limit === undefined) throw new ForbiddenException('You have no approval authority limit.');
    const record = await m.findOneOrFail(DecisionRecordEntity, { where: { applicationId: id }, order: { createdAt: 'DESC' } });
    const name = (await m.findOneBy(UserEntity, { id: user.id }))?.fullName ?? user.username;
    return { app, rec, limit, config, record, name };
  }
}
