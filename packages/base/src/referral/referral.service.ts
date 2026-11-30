import { Inject, Injectable } from '@nestjs/common';
import { ExpiryService } from '../closure/expiry.service';
import { DataSource, In } from 'typeorm';
import { Money } from '@whitebank/core';
import type {
  Paged,
  PageWindow,
  ApplicationStatus,
  AuthUser,
  QueueRowDto,
  ReasonCodeEntry,
  RecommendationDecision,
  RuleSetConfig,
} from '@whitebank/core';
import {
  ApplicantEntity,
  ApplicationEntity,
  CaseHistoryEntity,
  DecisionRecordEntity,
  RecommendationEntity,
  RuleSetVersionEntity,
  UserEntity,
} from '../entities';
import { raisedTriggersFor } from '../income-verification/raised-triggers';

/** The role queues (LND-WF-002, Partial: role queues only). */
@Injectable()
export class ReferralService {
  constructor(
    @Inject(DataSource) private readonly dataSource: DataSource,
    private readonly expiry: ExpiryService,
  ) {}

  /** Referred cases for the loan officer, oldest first. */
  async referralQueue(user: AuthUser): Promise<QueueRowDto[]> {
    return (await this.referralQueuePage(user)).rows;
  }

  /**
   * One window of the Referred cases, oldest referred first (cases with no Referred entry first), the application id as
   * tiebreak. The order is made in SQL so the window can be cut there; rows() then runs for the page's ids only (AC-S14A-09).
   */
  async referralQueuePage(_user: AuthUser, page: PageWindow = {}): Promise<Paged<QueueRowDto>> {
    await this.expiry.expireDue();
    const [{ n }]: { n: string }[] = await this.dataSource.query(`SELECT count(*) AS n FROM applications WHERE status = 'Referred'`);
    const ids: { id: string }[] = await this.dataSource.query(
      `SELECT a.id FROM applications a WHERE a.status = 'Referred'
       ORDER BY (SELECT min(h.created_at) FROM case_history h WHERE h.application_id = a.id AND h.to_status = 'Referred') ASC NULLS FIRST, a.id
       LIMIT $1::bigint OFFSET $2::bigint`,
      [page.limit ?? null, page.offset ?? null],
    );
    return { rows: await this.rows(await this.inOrder(ids.map((r) => r.id))), total: Number(n) };
  }

  /** Cases that have a recommendation, for the approver, newest first, with the limit headroom. */
  async approvalQueue(user: AuthUser): Promise<QueueRowDto[]> {
    return (await this.approvalQueuePage(user)).rows;
  }

  async approvalQueuePage(user: AuthUser, page: PageWindow = {}): Promise<Paged<QueueRowDto>> {
    await this.expiry.expireDue();
    const qb = this.dataSource
      .getRepository(ApplicationEntity)
      .createQueryBuilder('a')
      .where('a.status IN (:...s)', { s: ['Recommended', 'Escalated', 'Approved'] })
      .andWhere('EXISTS (SELECT 1 FROM recommendations r WHERE r.application_id = a.id)')
      .orderBy('a.updatedAt', 'DESC')
      .addOrderBy('a.id', 'DESC');
    if (page.limit !== undefined) qb.take(page.limit);
    if (page.offset !== undefined) qb.skip(page.offset);
    const [apps, total] = await qb.getManyAndCount();
    return { rows: await this.rows(apps, user), total };
  }

  private async inOrder(ids: string[]): Promise<ApplicationEntity[]> {
    if (ids.length === 0) return [];
    const byId = new Map((await this.dataSource.getRepository(ApplicationEntity).findBy({ id: In(ids) })).map((a) => [a.id, a]));
    return ids.map((id) => byId.get(id)!);
  }

  private async rows(apps: ApplicationEntity[], approver?: AuthUser): Promise<QueueRowDto[]> {
    if (apps.length === 0) return [];
    const m = this.dataSource.manager;
    const ids = apps.map((a) => a.id);
    const applicants = new Map((await m.findBy(ApplicantEntity, { id: In(apps.map((a) => a.applicantId)) })).map((a) => [a.id, a.name]));
    const decisions = new Map((await m.findBy(DecisionRecordEntity, { applicationId: In(ids) })).map((d) => [d.applicationId, d]));
    const recs = new Map((await m.findBy(RecommendationEntity, { applicationId: In(ids) })).map((r) => [r.applicationId, r]));
    const authorIds = [...recs.values()].map((r) => r.authorId);
    const authors = new Map((authorIds.length ? await m.findBy(UserEntity, { id: In(authorIds) }) : []).map((u) => [u.id, u.fullName]));
    const ruleSets = new Map((await m.findBy(RuleSetVersionEntity, { id: In(apps.map((a) => a.ruleSetVersionId)) })).map((r) => [r.id, r.config as RuleSetConfig]));
    const referredAt = new Map<string, Date>();
    for (const h of await m.find(CaseHistoryEntity, { where: { applicationId: In(ids), toStatus: 'Referred' }, order: { id: 'ASC' } })) {
      if (!referredAt.has(h.applicationId)) referredAt.set(h.applicationId, h.createdAt);
    }
    const raised = await raisedTriggersFor(m, ids);
    return apps.map((a) => {
      const rec = recs.get(a.id);
      const trigger = ((decisions.get(a.id)?.reasonCodes ?? []) as ReasonCodeEntry[]).find((c) => c.code.startsWith('RF_'));
      const limit = approver ? ruleSets.get(a.ruleSetVersionId)?.authorityLimits?.[approver.id] : undefined;
      return {
        applicationId: a.id,
        applicantName: applicants.get(a.applicantId) ?? '',
        amount: a.amount,
        tenorMonths: a.tenorMonths,
        status: a.status as ApplicationStatus,
        primaryTrigger: trigger?.code ?? raised.get(a.id)?.[0]?.code ?? null,
        referredAt: referredAt.get(a.id)?.toISOString() ?? null,
        recommendation: rec
          ? {
              decision: rec.decision as RecommendationDecision,
              amount: rec.amount,
              tenorMonths: rec.tenorMonths,
              reasonCode: rec.reasonCode,
              authorName: authors.get(rec.authorId) ?? '',
            }
          : null,
        // Every recommendation on a referred case departs from the automated outcome (A31).
        override: rec !== undefined,
        headroom: limit && rec ? new Money(limit).minus(rec.amount ?? a.amount).toFixed(2) : null,
      };
    });
  }
}
