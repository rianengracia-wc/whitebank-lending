import { ConflictException, ForbiddenException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { DataSource, In, Not, type EntityManager } from 'typeorm';
import {
  ACCEPTED_OR_LATER,
  CLOSED_STATUSES,
  CONSENT_TYPES,
  Money,
  ValidationFailedException,
  can,
  type ApplicantDto,
  type ApplicationDto,
  type ApplicationStatus,
  type AuthUser,
  type ConsentType,
  type CreateApplicationRequest,
  type DecisionDto,
  type FieldError,
  type HistoryEntryDto,
  type ProductDto,
  type RuleSetConfig,
} from '@whitebank/core';
import {
  ApplicantEntity,
  ApplicationConsentEntity,
  ApplicationEntity,
  ProductEntity,
  RuleSetVersionEntity,
  UserEntity,
} from '../entities';
import { DecisionService, toDecisionDto } from '../decisioning/service';
import { HISTORY_SERVICE, type IHistoryService } from '../history';
import { TENANT_ID } from '../seed-data';

const CHANNEL = 'staff';

@Injectable()
export class ApplicationsService {
  constructor(
    @Inject(DataSource) private readonly dataSource: DataSource,
    @Inject(HISTORY_SERVICE) private readonly history: IHistoryService,
    private readonly decisions: DecisionService,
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
    const id = await this.dataSource.transaction(async (m) => {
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

      const ruleSet = await m.findOneOrFail(RuleSetVersionEntity, { where: { productId: product.id }, order: { createdAt: 'DESC', version: 'DESC' } });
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
      await this.decisions.decide(m, saved, ruleSet);
      return saved.id;
    });
    return (await this.load([id]))[0];
  }

  async list(user: AuthUser): Promise<ApplicationDto[]> {
    const where = can(user.role, 'view_all_applications') ? {} : { status: In([...ACCEPTED_OR_LATER]) };
    const rows = await this.dataSource.getRepository(ApplicationEntity).find({ where, order: { createdAt: 'DESC' } });
    return this.load(rows.map((r) => r.id));
  }

  async get(user: AuthUser, id: string): Promise<ApplicationDto> {
    await this.visible(user, id);
    return (await this.load([id]))[0];
  }

  async getHistory(user: AuthUser, id: string): Promise<HistoryEntryDto[]> {
    await this.visible(user, id);
    return this.history.list(id);
  }

  async getDecision(user: AuthUser, id: string): Promise<DecisionDto> {
    await this.visible(user, id);
    const record = await this.decisions.getRecord(id);
    if (!record) throw new NotFoundException('This application has no decision yet.');
    return toDecisionDto(record);
  }

  async replay(user: AuthUser, id: string): Promise<DecisionDto & { matchesStored: boolean }> {
    await this.visible(user, id);
    const result = await this.decisions.replay(id);
    if (!result) throw new NotFoundException('This application has no decision yet.');
    return result;
  }

  /** 404 when the case does not exist, 403 when the role may not see its status (read visibility only). */
  private async visible(user: AuthUser, id: string): Promise<void> {
    const app = await this.dataSource.getRepository(ApplicationEntity).findOneBy({ id });
    if (!app) throw new NotFoundException('That application does not exist.');
    if (!can(user.role, 'view_all_applications') && !ACCEPTED_OR_LATER.includes(app.status as ApplicationStatus)) {
      throw new ForbiddenException('Your role cannot open this case yet.');
    }
  }

  /** Builds the DTOs for the given ids, in the given order. */
  private async load(ids: string[], m: EntityManager = this.dataSource.manager): Promise<ApplicationDto[]> {
    if (ids.length === 0) return [];
    const apps = await m.findBy(ApplicationEntity, { id: In(ids) });
    const byId = new Map(apps.map((a) => [a.id, a]));
    const applicants = new Map((await m.findBy(ApplicantEntity, { id: In(apps.map((a) => a.applicantId)) })).map((a) => [a.id, a]));
    const products = new Map((await m.find(ProductEntity)).map((p) => [p.id, p]));
    const ruleSets = new Map((await m.findBy(RuleSetVersionEntity, { id: In(apps.map((a) => a.ruleSetVersionId)) })).map((r) => [r.id, r]));
    const consents = await m.find(ApplicationConsentEntity, { where: { applicationId: In(ids) }, order: { type: 'ASC' } });
    return ids.map((id) => {
      const a = byId.get(id)!;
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
          a.offeredAmount !== null && a.offeredTenorMonths !== null
            ? { amount: a.offeredAmount, tenorMonths: a.offeredTenorMonths, annualRate: products.get(a.productId)?.annualRate ?? '' }
            : null,
        // Filled by the referral, recommendation and approval modules (waves 2 and 3); the contract is frozen here.
        referral: null,
        recommendation: null,
        approval: null,
        authorityLimit: null,
        simulated: true,
      };
    });
  }
}
