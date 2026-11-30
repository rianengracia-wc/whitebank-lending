import { ConflictException, ForbiddenException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import type { ComplianceDetailDto, ComplianceRowDto, Paged, PageWindow } from '@whitebank/core';
import { DataSource, type EntityManager } from 'typeorm';
import {
  ApplicantEntity,
  ApplicationEntity,
  CheckResultEntity,
  ComplianceEscalationEntity,
  DecisionRecordEntity,
} from '../entities';
import { HISTORY_SERVICE } from '../history';
import type { IHistoryService } from '../history';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const REASON = 'KO_SANCTIONS';

/**
 * Compliance escalation of a sanctions decline (design D9). `escalate` is called by DecisionService.record and
 * `assertWritable` by the recommendation, approval, offer and booking actions, both wired by the main session.
 */
@Injectable()
export class ComplianceService {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    @Inject(HISTORY_SERVICE) private readonly history: IHistoryService,
  ) {}

  /**
   * Stores the escalation row and its history entry in the decision's own transaction. Only called for a KO_SANCTIONS
   * decline; the unique key on application_id refuses a second escalation of the same case.
   */
  async escalate(m: EntityManager, app: ApplicationEntity, record: DecisionRecordEntity): Promise<void> {
    const screening = await m.findOne(CheckResultEntity, { where: { applicationId: app.id, kind: 'kyc_aml' }, order: { createdAt: 'DESC' } });
    await m.insert(ComplianceEscalationEntity, {
      tenantId: app.tenantId,
      applicationId: app.id,
      decisionRecordId: record.id,
      reasonCode: REASON,
      detail: { rule: 'sanctions', screening: screening?.result ?? null },
    });
    await this.history.append(m, {
      tenantId: app.tenantId,
      applicationId: app.id,
      actor: { type: 'system', name: 'System' },
      action: 'Escalated to Compliance',
      fromStatus: 'Declined',
      toStatus: 'Declined',
      note: { reasonCode: REASON },
      simulated: true,
    });
  }

  /** Throws 409 "This case is under Compliance review and is read-only." when the case is escalated. */
  async assertWritable(m: EntityManager, applicationId: string): Promise<void> {
    if (await m.existsBy(ComplianceEscalationEntity, { applicationId })) {
      throw new ConflictException('This case is under Compliance review and is read-only.');
    }
  }

  // shortcut: no tenant_id predicate, one tenant in the MVP (A14); add it with multi-tenancy (S11).
  async queue(): Promise<ComplianceRowDto[]> {
    return (await this.queuePage()).rows;
  }

  async queuePage(page: PageWindow = {}): Promise<Paged<ComplianceRowDto>> {
    const [{ n }]: { n: string }[] = await this.dataSource.query(
      `SELECT count(*) AS n FROM compliance_escalations e JOIN applications a ON a.id = e.application_id JOIN applicants p ON p.id = a.applicant_id`,
    );
    const rows: { application_id: string; name: string; amount: string; tenor_months: number; created_at: Date }[] = await this.dataSource.query(
      `SELECT e.application_id, p.name, a.amount, a.tenor_months, e.created_at
         FROM compliance_escalations e
         JOIN applications a ON a.id = e.application_id
         JOIN applicants p ON p.id = a.applicant_id
        ORDER BY e.created_at DESC, e.id DESC
        LIMIT $1::bigint OFFSET $2::bigint`,
      [page.limit ?? null, page.offset ?? null],
    );
    return {
      total: Number(n),
      rows: rows.map((r) => ({
        applicationId: r.application_id,
        applicantName: r.name,
        amount: r.amount,
        tenorMonths: r.tenor_months,
        escalatedAt: r.created_at.toISOString(),
      })),
    };
  }

  async detail(applicationId: string): Promise<ComplianceDetailDto> {
    const m = this.dataSource.manager;
    const app = UUID.test(applicationId) ? await m.findOneBy(ApplicationEntity, { id: applicationId }) : null;
    if (!app) throw new NotFoundException('That application does not exist.');
    const esc = await m.findOneBy(ComplianceEscalationEntity, { applicationId });
    if (!esc) throw new ForbiddenException('This case has not been escalated to Compliance.');
    const [applicant, record, screening] = await Promise.all([
      m.findOneBy(ApplicantEntity, { id: app.applicantId }),
      m.findOneBy(DecisionRecordEntity, { id: esc.decisionRecordId }),
      m.findOne(CheckResultEntity, { where: { applicationId, kind: 'kyc_aml' }, order: { createdAt: 'DESC' } }),
    ]);
    const codes = (record?.reasonCodes ?? []) as { code: string; staffText: string }[];
    return {
      applicationId,
      applicantName: applicant?.name ?? '',
      escalatedAt: esc.createdAt.toISOString(),
      reasonCode: esc.reasonCode,
      staffText: codes.find((c) => c.code === esc.reasonCode)?.staffText ?? '',
      screening: { result: screening?.result ?? null, raw: screening?.raw ?? null },
      simulated: true,
    };
  }
}
