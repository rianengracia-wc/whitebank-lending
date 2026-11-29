import { ComplianceService } from '../compliance';
import { ConsentsService } from '../consents/consents.service';
import { ConflictException, ForbiddenException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { DataSource, type EntityManager } from 'typeorm';
import { Money, ValidationFailedException, can } from '@whitebank/core';
import type { AuthUser, FieldError, OverrideReasonDto, RecommendationDto, RecommendationRequest } from '@whitebank/core';
import { ApplicationsService } from '../applications';
import { ApplicationEntity, DecisionRecordEntity, OverrideReasonCodeEntity, ProductEntity, RecommendationEntity, UserEntity } from '../entities';
import { HISTORY_SERVICE, type IHistoryService } from '../history';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** A loan officer's recommendation on a referred case (LND-WF-006, LND-AIS-011). */
@Injectable()
export class RecommendationsService {
  constructor(
    @Inject(DataSource) private readonly dataSource: DataSource,
    @Inject(HISTORY_SERVICE) private readonly history: IHistoryService,
    private readonly applications: ApplicationsService,
    private readonly compliance: ComplianceService,
    private readonly consents: ConsentsService,
  ) {}

  /** Records the one recommendation of a Referred case; the case becomes Recommended. One transaction, row locked. */
  async recommend(id: string, body: RecommendationRequest, user: AuthUser): Promise<RecommendationDto> {
    if (!can(user.role, 'recommend')) throw new ForbiddenException('Only a loan officer can recommend.');
    return this.dataSource.transaction(async (m) => {
      const app = UUID.test(id)
        ? await m.getRepository(ApplicationEntity).createQueryBuilder('a').setLock('pessimistic_write').where('a.id = :id', { id }).getOne()
        : null;
      if (!app) throw new NotFoundException('That application does not exist.');
      await this.compliance.assertWritable(m, id);
      await this.consents.assertNotRevoked(m, app);
      if (app.status !== 'Referred') throw new ConflictException('Only a referred application can be recommended.');
      if (await m.existsBy(RecommendationEntity, { applicationId: id })) throw new ConflictException('This application already has a recommendation.');

      const errors: FieldError[] = [];
      let amount: string | null = null;
      let tenor: number | null = null;
      if (body.decision === 'counter_offer') {
        const product = await m.findOneByOrFail(ProductEntity, { id: app.productId });
        const a = new Money(body.amount!);
        if (a.lt(product.minAmount) || a.gt(product.maxAmount)) {
          errors.push({ field: 'amount', message: `Amount must be between ${product.minAmount} and ${product.maxAmount}` });
        }
        if (body.tenorMonths! < product.minTenorMonths || body.tenorMonths! > product.maxTenorMonths) {
          errors.push({ field: 'tenorMonths', message: `Tenor must be between ${product.minTenorMonths} and ${product.maxTenorMonths} months` });
        }
        amount = a.toFixed(2);
        tenor = body.tenorMonths!;
      }
      if (!(await m.existsBy(OverrideReasonCodeEntity, { code: body.reasonCode }))) errors.push({ field: 'reasonCode', message: 'Unknown reason code' });
      if (errors.length > 0) throw new ValidationFailedException(errors);

      const record = await m.findOne(DecisionRecordEntity, { where: { applicationId: id }, order: { createdAt: 'DESC' } });
      if (!record) throw new ConflictException('This application has no decision record.');
      const saved = await m.save(
        RecommendationEntity,
        m.create(RecommendationEntity, {
          tenantId: app.tenantId,
          applicationId: id,
          decisionRecordId: record.id,
          decision: body.decision,
          amount,
          tenorMonths: tenor,
          reasonCode: body.reasonCode,
          rationale: body.rationale,
          authorId: user.id,
        }),
      );
      await m.update(ApplicationEntity, { id }, { status: 'Recommended', updatedAt: new Date() });
      const name = (await m.findOneBy(UserEntity, { id: user.id }))?.fullName ?? user.username;
      await this.history.append(m, {
        tenantId: app.tenantId,
        applicationId: id,
        actor: { type: 'user', id: user.id, name },
        action: 'recommend',
        fromStatus: 'Referred',
        toStatus: 'Recommended',
        note: { decision: body.decision, amount, tenorMonths: tenor, reasonCode: body.reasonCode, rationale: body.rationale },
      });
      return this.dto(m, saved);
    });
  }

  /** The recommendation of a case the user may see; null when there is none. */
  async get(id: string, user: AuthUser): Promise<RecommendationDto | null> {
    const m = this.dataSource.manager;
    const app = UUID.test(id) ? await m.findOneBy(ApplicationEntity, { id }) : null;
    if (!app) throw new NotFoundException('That application does not exist.');
    if (!(await this.applications.canSee(user, app, m))) throw new ForbiddenException('Your role cannot open this case yet.');
    const rec = await m.findOneBy(RecommendationEntity, { applicationId: id });
    return rec ? this.dto(m, rec) : null;
  }

  /** The seeded override reason codes, for the recommendation form. */
  async overrideReasons(): Promise<OverrideReasonDto[]> {
    const rows = await this.dataSource.getRepository(OverrideReasonCodeEntity).find({ order: { code: 'ASC' } });
    return rows.map((r) => ({ code: r.code, label: r.label }));
  }

  private async dto(m: EntityManager, r: RecommendationEntity): Promise<RecommendationDto> {
    const author = await m.findOneBy(UserEntity, { id: r.authorId });
    return {
      id: r.id,
      applicationId: r.applicationId,
      decisionRecordId: r.decisionRecordId,
      decision: r.decision as RecommendationDto['decision'],
      amount: r.amount,
      tenorMonths: r.tenorMonths,
      reasonCode: r.reasonCode,
      rationale: r.rationale,
      authorId: r.authorId,
      authorName: author?.fullName ?? '',
      createdAt: r.createdAt.toISOString(),
    };
  }
}
