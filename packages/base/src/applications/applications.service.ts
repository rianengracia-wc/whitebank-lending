import { raisedTriggersFor } from '../income-verification/raised-triggers';
import { ConflictException, ForbiddenException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { DataSource, In, Not, type EntityManager } from 'typeorm';
import {
  ACCEPTED_OR_LATER,
  CLOSED_STATUSES,
  CONSENT_TYPES,
  TERMINAL_STATUSES,
  Money,
  ValidationFailedException,
  redactForRole,
  type RedactableCase,
  can,
  type ApplicantDto,
  type ApplicationsQuery,
  type Paged,
  type ApplicationDto,
  type ApplicationStatus,
  type ApprovalDto,
  GENERIC_DECLINE_TEXT,
  type ApprovalOutcome,
  type AuthUser,
  type ConsentType,
  type CreateApplicationRequest,
  type DecisionDto,
  type FieldError,
  type HistoryEntryDto,
  type ProductDto,
  type RecommendationDecision,
  type RecommendationDto,
  type ReferralDto,
  type ReasonCodeEntry,
  type RuleSetConfig,
} from '@whitebank/core';
import {
  ApplicantEntity,
  ApplicationConsentEntity,
  ApplicationEntity,
  ApprovalEntity,
  BookingRequestEntity,
  ComplianceEscalationEntity,
  CaseHistoryEntity,
  DecisionRecordEntity,
  ProductEntity,
  RecommendationEntity,
  RuleSetVersionEntity,
  UserEntity,
} from '../entities';
import { ExpiryService } from '../closure/expiry.service';
import { DecisionService } from '../decisioning/service';
import { HISTORY_SERVICE, type IHistoryService } from '../history';
import { TENANT_ID } from '../seed-data';

const CHANNEL = 'staff';

const NO_OFFER_STATUSES: ApplicationStatus[] = ['Referred', 'Recommended', 'Escalated'];

@Injectable()
export class ApplicationsService {
  constructor(
    @Inject(DataSource) private readonly dataSource: DataSource,
    @Inject(HISTORY_SERVICE) private readonly history: IHistoryService,
    private readonly decisions: DecisionService,
    private readonly expiry: ExpiryService,
  ) {}

  async listApplicants(): Promise<ApplicantDto[]> {
    const rows = await this.dataSource.getRepository(ApplicantEntity).find({ order: { name: 'ASC' } });
    return rows.map((a) => ({ id: a.id, name: a.name }));
  }

  async listProducts(): Promise<ProductDto[]> {
    const rows = await this.dataSource.getRepository(ProductEntity).find({ order: { name: 'ASC' } });
    return rows.map((p) => ({
      id: p.id,
      code: p.code,
      name: p.name,
      minAmount: p.minAmount,
      maxAmount: p.maxAmount,
      minTenorMonths: p.minTenorMonths,
      maxTenorMonths: p.maxTenorMonths,
      annualRate: p.annualRate,
    }));
  }

  async create(user: AuthUser, body: CreateApplicationRequest): Promise<ApplicationDto> {
    await this.expiry.expireDue(); // a lapsed offer must not block the duplicate check below
    // Step 1 (design D3): save the application and commit, so an outage or a crash below never loses it.
    const { saved, ruleSet } = await this.dataSource.transaction(async (m) => {
      const product = await m.findOneBy(ProductEntity, { id: body.productId });
      const applicant = await m.findOneBy(ApplicantEntity, { id: body.applicantId });
      const errors: FieldError[] = [];
      if (!applicant) errors.push({ field: 'applicantId', message: 'Unknown applicant' });
      if (!product) errors.push({ field: 'productId', message: 'Unknown product' });
      if (product) {
        const amount = new Money(body.amount);
        if (amount.lt(product.minAmount) || amount.gt(product.maxAmount)) {
          errors.push({ field: 'amount', message: `Amount must be between ${product.minAmount} and ${product.maxAmount}` });
        }
        if (body.tenorMonths < product.minTenorMonths || body.tenorMonths > product.maxTenorMonths) {
          errors.push({ field: 'tenorMonths', message: `Tenor must be between ${product.minTenorMonths} and ${product.maxTenorMonths} months` });
        }
      }
      for (const type of CONSENT_TYPES) {
        if (!body.consents.includes(type)) errors.push({ field: 'consents', message: `Missing consent: ${type}` });
      }
      if (errors.length > 0 || !applicant || !product) throw new ValidationFailedException(errors);

      // shortcut: no database constraint backs this check, so two simultaneous submits could both pass; add a partial unique index later.
      const open = await m.countBy(ApplicationEntity, {
        applicantId: applicant.id,
        productId: product.id,
        status: Not(In([...CLOSED_STATUSES])),
      });
      if (open > 0) throw new ConflictException('This applicant already has an open application for this product.');

      const ruleSet = await m
        .createQueryBuilder(RuleSetVersionEntity, 'r')
        // The Published version in force now: the latest effective date that is not after this moment (S9a effective dates).
        .where(`r.productId = :productId AND r.status = 'published' AND r.effectiveFrom <= clock_timestamp()`, { productId: product.id })
        .orderBy('r.effectiveFrom', 'DESC')
        .getOneOrFail();
      const config = ruleSet.config as RuleSetConfig;
      const saved = await m.save(
        ApplicationEntity,
        m.create(ApplicationEntity, {
          tenantId: TENANT_ID,
          applicantId: applicant.id,
          productId: product.id,
          ruleSetVersionId: ruleSet.id,
          amount: new Money(body.amount).toFixed(2),
          tenorMonths: body.tenorMonths,
          status: 'Submitted',
          createdBy: user.id,
        }),
      );
      const now = new Date();
      for (const type of CONSENT_TYPES) {
        await m.insert(ApplicationConsentEntity, {
          tenantId: TENANT_ID,
          applicationId: saved.id,
          type,
          grantedAt: now,
          termsVersion: config.termsVersion,
          channel: CHANNEL,
        });
      }
      const actor = await m.findOneBy(UserEntity, { id: user.id });
      await this.history.append(m, {
        tenantId: TENANT_ID,
        applicationId: saved.id,
        actor: { type: 'user', id: user.id, name: actor?.fullName ?? user.username },
        action: 'Submitted',
        fromStatus: null,
        toStatus: 'Submitted',
      });
      return { saved, ruleSet };
    });
    // Step 2: the ports outside any transaction, then one transaction to record. An unexpected error here leaves the
    // application Submitted (500, and the duplicate-open check blocks a second submit); there is no sweeper (known limit).
    const gathered = await this.decisions.gather(saved);
    await this.dataSource.transaction((m) => this.decisions.record(m, saved, ruleSet, gathered));
    return (await this.load([saved.id], user))[0];
  }

  async list(user: AuthUser): Promise<ApplicationDto[]> {
    return (await this.listPage(user)).rows;
  }

  /** One window of the list, newest first with the id as tiebreak; the total counts what the role may see and the filter keeps (AC-S14A-01, 02, 05, 06). */
  async listPage(user: AuthUser, query: ApplicationsQuery = {}): Promise<Paged<ApplicationDto>> {
    await this.expiry.expireDue();
    const qb = this.dataSource.getRepository(ApplicationEntity).createQueryBuilder('a').orderBy('a.createdAt', 'DESC').addOrderBy('a.id', 'DESC');
    if (user.role === 'approver') qb.where('EXISTS (SELECT 1 FROM recommendations r WHERE r.application_id = a.id)');
    else if (user.role === 'compliance') qb.where('EXISTS (SELECT 1 FROM compliance_escalations c WHERE c.application_id = a.id)');
    else if (user.role === 'demo_operator') qb.where('1 = 0');
    else if (!can(user.role, 'view_all_applications')) qb.where('a.status IN (:...accepted)', { accepted: [...ACCEPTED_OR_LATER] });
    // The filter is ANDed beside the role predicate, so it can never widen what a role sees.
    if (query.status) qb.andWhere('a.status = :status', { status: query.status });
    if (query.limit !== undefined) qb.take(query.limit);
    if (query.offset !== undefined) qb.skip(query.offset);
    const [rows, total] = await qb.getManyAndCount();
    // load() answers in the order of the ids it is given, which is the page order.
    return { rows: await this.load(rows.map((r) => r.id), user), total };
  }

  async get(user: AuthUser, id: string): Promise<ApplicationDto> {
    await this.visible(user, id);
    return (await this.load([id], user))[0];
  }

  async getHistory(user: AuthUser, id: string): Promise<HistoryEntryDto[]> {
    await this.visible(user, id);
    return (await this.redact(user, id, { history: await this.history.list(id) })).history!;
  }

  async getDecision(user: AuthUser, id: string): Promise<DecisionDto> {
    await this.visible(user, id);
    const dto = await this.decisions.getDto(id);
    if (!dto) throw new NotFoundException('This application has no decision yet.');
    return (await this.redact(user, id, { decision: dto })).decision!;
  }

  async replay(user: AuthUser, id: string): Promise<DecisionDto & { matchesStored: boolean }> {
    await this.visible(user, id);
    const result = await this.decisions.replay(id);
    if (!result) throw new NotFoundException('This application has no decision yet.');
    const { matchesStored, ...decision } = result;
    // Redacted for every role except Compliance on an escalated case; matchesStored is a boolean and stays.
    return { ...(await this.redact(user, id, { decision })).decision!, matchesStored };
  }

  /**
   * Role visibility (design D7): the officer sees every case, the approver sees cases that have a recommendation, and
   * loan operations and the supervisor see Offer accepted or later. Reused by the recommendation read.
   */
  async canSee(user: AuthUser, app: { id: string; status: string }, m: EntityManager = this.dataSource.manager): Promise<boolean> {
    if (can(user.role, 'view_all_applications')) return true;
    if (user.role === 'approver') return m.existsBy(RecommendationEntity, { applicationId: app.id });
    // Compliance sees only the cases escalated to it (AC-S3-19); the demo operator sees none.
    if (user.role === 'compliance') return m.existsBy(ComplianceEscalationEntity, { applicationId: app.id });
    if (user.role === 'demo_operator') return false;
    return can(user.role, 'view_accepted_applications') && ACCEPTED_OR_LATER.includes(app.status as ApplicationStatus);
  }

  /** What this role may see of an escalated case (A44, design D10); any other case is returned as it is. */
  private async redact<T extends RedactableCase>(user: AuthUser, id: string, view: T): Promise<T> {
    const escalated = await this.dataSource.manager.existsBy(ComplianceEscalationEntity, { applicationId: id });
    return redactForRole(user.role, escalated, view);
  }

  /** 404 when the case does not exist, 403 when the role may not see it (read visibility only). */
  private async visible(user: AuthUser, id: string): Promise<void> {
    await this.expiry.expireDue();
    const app = await this.dataSource.getRepository(ApplicationEntity).findOneBy({ id });
    if (!app) throw new NotFoundException('That application does not exist.');
    if (!(await this.canSee(user, app))) throw new ForbiddenException('Your role cannot open this case yet.');
  }

  /** Builds the DTOs for the given ids, in the given order. */
  private async load(ids: string[], user: AuthUser, m: EntityManager = this.dataSource.manager): Promise<ApplicationDto[]> {
    if (ids.length === 0) return [];
    const apps = await m.findBy(ApplicationEntity, { id: In(ids) });
    const byId = new Map(apps.map((a) => [a.id, a]));
    const applicants = new Map((await m.findBy(ApplicantEntity, { id: In(apps.map((a) => a.applicantId)) })).map((a) => [a.id, a]));
    const products = new Map((await m.find(ProductEntity)).map((p) => [p.id, p]));
    const ruleSets = new Map((await m.findBy(RuleSetVersionEntity, { id: In(apps.map((a) => a.ruleSetVersionId)) })).map((r) => [r.id, r]));
    const consents = await m.find(ApplicationConsentEntity, { where: { applicationId: In(ids) }, order: { type: 'ASC' } });
    const recs = new Map((await m.findBy(RecommendationEntity, { applicationId: In(ids) })).map((r) => [r.applicationId, r]));
    const apprs = new Map((await m.findBy(ApprovalEntity, { applicationId: In(ids) })).map((r) => [r.applicationId, r]));
    const decisions = new Map((await m.findBy(DecisionRecordEntity, { applicationId: In(ids) })).map((r) => [r.applicationId, r]));
    const escalated = new Set((await m.findBy(ComplianceEscalationEntity, { applicationId: In(ids) })).map((e) => e.applicationId));
    const failedBookings = new Map((await m.findBy(BookingRequestEntity, { applicationId: In(ids), status: 'failed' })).map((b) => [b.applicationId, b]));
    const raised = await raisedTriggersFor(m, ids);
    const referredAt = new Map<string, Date>();
    for (const h of await m.find(CaseHistoryEntity, { where: { applicationId: In(ids), toStatus: 'Referred' }, order: { id: 'ASC' } })) {
      if (!referredAt.has(h.applicationId)) referredAt.set(h.applicationId, h.createdAt);
    }
    const userIds = [...recs.values()].map((r) => r.authorId).concat([...apprs.values()].map((r) => r.approverId), apps.flatMap((a) => (a.closedBy ? [a.closedBy] : [])));
    const names = new Map((userIds.length ? await m.findBy(UserEntity, { id: In(userIds) }) : []).map((u) => [u.id, u.fullName]));
    return ids.map((id) => {
      const a = byId.get(id)!;
      const rec = recs.get(id);
      const appr = apprs.get(id);
      // A trigger raised after the decision (S5b income mismatch) follows the decision's own and is never part of its record.
      const triggers = [...((decisions.get(id)?.reasonCodes ?? []) as ReasonCodeEntry[]).filter((c) => c.code.startsWith('RF_')), ...(raised.get(id) ?? [])];
      const referral: ReferralDto | null = referredAt.has(id)
        ? { primaryTrigger: triggers[0]?.code ?? null, triggers, referredAt: referredAt.get(id)!.toISOString() }
        : null;
      const recommendation: RecommendationDto | null = rec
        ? {
            id: rec.id,
            applicationId: id,
            decisionRecordId: rec.decisionRecordId,
            decision: rec.decision as RecommendationDecision,
            amount: rec.amount,
            tenorMonths: rec.tenorMonths,
            reasonCode: rec.reasonCode,
            rationale: rec.rationale,
            authorId: rec.authorId,
            authorName: names.get(rec.authorId) ?? '',
            createdAt: rec.createdAt.toISOString(),
          }
        : null;
      const approval: ApprovalDto | null = appr
        ? {
            id: appr.id,
            applicationId: id,
            decisionRecordId: appr.decisionRecordId,
            outcome: appr.outcome as ApprovalOutcome,
            approverId: appr.approverId,
            approverName: names.get(appr.approverId) ?? '',
            amount: appr.amount,
            limit: appr.limitAmount,
            reasonCode: appr.reasonCode,
            rationale: appr.rationale,
            borrowerText:
              appr.outcome === 'declined'
                ? ((ruleSets.get(a.ruleSetVersionId)?.config as RuleSetConfig | undefined)?.reasonCodes?.[appr.reasonCode ?? '']?.borrowerText ?? GENERIC_DECLINE_TEXT)
                : null,
            createdAt: appr.createdAt.toISOString(),
          }
        : null;
      const limits = (ruleSets.get(a.ruleSetVersionId)?.config as RuleSetConfig | undefined)?.authorityLimits;
      return {
        id: a.id,
        applicantId: a.applicantId,
        applicantName: applicants.get(a.applicantId)?.name ?? '',
        productId: a.productId,
        amount: a.amount,
        tenorMonths: a.tenorMonths,
        annualRate: products.get(a.productId)?.annualRate ?? '',
        status: a.status as ApplicationStatus,
        ruleSetVersion: ruleSets.get(a.ruleSetVersionId)?.version ?? '',
        consents: consents
          .filter((c) => c.applicationId === id)
          .map((c) => ({ type: c.type as ConsentType, grantedAt: c.grantedAt.toISOString(), termsVersion: c.termsVersion, channel: c.channel })),
        createdAt: a.createdAt.toISOString(),
        createdBy: a.createdBy,
        offerAcceptedAt: a.offerAcceptedAt?.toISOString() ?? null,
        offerAcceptedBy: a.offerAcceptedBy,
        offer:
          // A case sent back to Referred by an income mismatch keeps its auto-offer columns, but there is no offer until it is approved again (S5b).
          a.offeredAmount !== null && a.offeredTenorMonths !== null && !NO_OFFER_STATUSES.includes(a.status as ApplicationStatus)
            ? { amount: a.offeredAmount, tenorMonths: a.offeredTenorMonths, annualRate: products.get(a.productId)?.annualRate ?? '', expiresAt: a.offerExpiresAt?.toISOString() ?? null }
            : null,
        referral,
        recommendation,
        approval,
        authorityLimit: user.role === 'approver' ? (limits?.[user.id] ?? null) : null,
        readOnly: escalated.has(id),
        bookingFailure: failedBookings.has(id)
          ? {
              attempts: failedBookings.get(id)!.attempts,
              lastFailureReason: failedBookings.get(id)!.lastFailureReason ?? '',
              lastFailedAt: failedBookings.get(id)!.lastAttemptAt?.toISOString() ?? '',
              idempotencyKeyRef: failedBookings.get(id)!.idempotencyKey ?? '',
            }
          : null,
        closure:
          a.closedAt && a.closedReason !== null && (TERMINAL_STATUSES as readonly string[]).includes(a.status)
            ? { kind: a.status as 'Withdrawn' | 'Cancelled' | 'Expired', reason: a.closedReason, byName: a.closedBy ? (names.get(a.closedBy) ?? null) : null, at: a.closedAt.toISOString() }
            : null,
        simulated: true,
      };
    });
  }
}
