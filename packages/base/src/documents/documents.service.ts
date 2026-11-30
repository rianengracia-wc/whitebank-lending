import { ConflictException, ForbiddenException, Inject, Injectable, NotFoundException, ServiceUnavailableException, UnprocessableEntityException } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import {
  DOCUMENT_STORAGE_PORT,
  PortUnavailableError,
  VIRUS_SCAN_PORT,
  parseVirusScanResult,
  type DocumentStoragePort,
  type VirusScanPort,
  type VirusScanResult,
} from '@whitebank/contracts';
import {
  DOCUMENT_TYPES,
  DOCUMENT_TYPE_LABELS,
  MAX_DOCUMENT_BYTES,
  ValidationFailedException,
  can,
  isOpen,
  type ApplicationStatus,
  type AuthUser,
  type ChecklistItem,
  type DocumentContentDto,
  type DocumentGroupDto,
  type DocumentType,
  type DocumentMediaType,
  type DocumentVersionDto,
  type DocumentsViewDto,
  type IncomeCheckOutcome,
  type ReviewDocumentRequest,
  type UploadDocumentRequest,
} from '@whitebank/core';
import { DataSource, EntityManager } from 'typeorm';
import { ApplicationsService } from '../applications/applications.service';
import {
  ApplicationEntity,
  CaseDocumentRequirementEntity,
  DecisionRecordEntity,
  DocumentChecklistEntity,
  DocumentReviewEntity,
  DocumentVersionEntity,
  IncomeCheckEntity,
  UserEntity,
} from '../entities';
import { HISTORY_SERVICE, type IHistoryService } from '../history';
import { IntegrationService } from '../integration';
import { DocumentStoredHooks } from './documents.hooks';
import { decodeBase64, resolveChecklist, retainUntil, rowStatus, sanitizeFileName, sniffMediaType } from './rules';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SCAN_NOTE = 'the simulated virus scan';

/** Case documents for staff (S5a). Visibility is the case's (ADR-003 R1); writes are officer-only and need an open case. */
@Injectable()
export class DocumentsService {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    @Inject(VIRUS_SCAN_PORT) private readonly scan: VirusScanPort,
    @Inject(DOCUMENT_STORAGE_PORT) private readonly storage: DocumentStoragePort,
    @Inject(HISTORY_SERVICE) private readonly history: IHistoryService,
    private readonly applications: ApplicationsService,
    private readonly integration: IntegrationService,
    private readonly hooks: DocumentStoredHooks,
  ) {}

  /** 404 for an unknown case, 403 when the role may not see it yet. */
  private async visibleCase(user: AuthUser, id: string): Promise<ApplicationEntity> {
    const app = UUID.test(id) ? await this.dataSource.getRepository(ApplicationEntity).findOneBy({ id }) : null;
    if (!app) throw new NotFoundException('That application does not exist.');
    if (!(await this.applications.canSee(user, app))) throw new ForbiddenException('Your role cannot open this case yet.');
    return app;
  }

  private requireOpen(app: { status: string }): void {
    if (!isOpen(app.status as ApplicationStatus)) throw new ConflictException(`The case is ${app.status}; documents can no longer be changed.`);
  }

  /** The checklist version in force when the case was created (the earliest when none was yet). */
  private async checklistFor(app: ApplicationEntity, m: EntityManager): Promise<DocumentChecklistEntity> {
    const rows = await m.find(DocumentChecklistEntity, { where: { productId: app.productId }, order: { createdAt: 'ASC', id: 'ASC' } });
    if (rows.length === 0) throw new NotFoundException('No document checklist is configured for this product.');
    return rows.filter((r) => r.createdAt <= app.createdAt).pop() ?? rows[0];
  }

  /** Resolves the checklist once and pins it to the case; later calls only read the pinned rows. */
  private async pinned(app: ApplicationEntity, m: EntityManager = this.dataSource.manager): Promise<CaseDocumentRequirementEntity[]> {
    const read = () => m.find(CaseDocumentRequirementEntity, { where: { applicationId: app.id }, order: { createdAt: 'ASC', id: 'ASC' } });
    const existing = await read();
    if (existing.length > 0) return existing;
    const checklist = await this.checklistFor(app, m);
    const record = await m.findOneBy(DecisionRecordEntity, { applicationId: app.id });
    const years = (record?.inputs as { customer?: { employmentYears?: number } } | null)?.customer?.employmentYears;
    const items = resolveChecklist(checklist.items as ChecklistItem[], {
      requestedAmount: app.amount,
      employmentYears: typeof years === 'number' ? years : null,
    });
    if (items.length > 0) {
      await m
        .createQueryBuilder()
        .insert()
        .into(CaseDocumentRequirementEntity)
        .values(items.map((i) => ({ tenantId: app.tenantId, applicationId: app.id, checklistVersion: checklist.version, documentType: i.documentType, label: i.label })))
        .orIgnore()
        .execute();
    }
    return read();
  }

  private toDto(v: DocumentVersionEntity, review: DocumentReviewEntity | null): DocumentVersionDto {
    return {
      id: v.id,
      documentType: v.documentType as DocumentType,
      version: v.version,
      fileName: v.fileName,
      mediaType: v.mediaType as DocumentMediaType,
      sizeBytes: v.sizeBytes,
      sha256: v.sha256,
      scanVerdict: 'clean',
      scanSimulated: true,
      uploadedByName: v.uploadedByName,
      createdAt: v.createdAt.toISOString(),
      retainUntil: v.retainUntil.toISOString(),
      review: review
        ? { decision: review.decision as 'verified' | 'rejected', reason: review.reason, reviewerName: review.reviewerName, createdAt: review.createdAt.toISOString() }
        : null,
    };
  }

  async view(user: AuthUser, applicationId: string): Promise<DocumentsViewDto> {
    const app = await this.visibleCase(user, applicationId);
    const m = this.dataSource.manager;
    const reqs = await this.pinned(app);
    const versions = await m.find(DocumentVersionEntity, { where: { applicationId: app.id }, order: { documentType: 'ASC', version: 'ASC' } });
    const reviews = await m.find(DocumentReviewEntity, { where: { applicationId: app.id }, order: { createdAt: 'DESC', id: 'DESC' } });
    const checks = new Map((await m.find(IncomeCheckEntity, { where: { applicationId: app.id } })).map((c) => [c.versionId, c]));
    const latestReview = new Map<string, DocumentReviewEntity>();
    for (const r of reviews) if (!latestReview.has(r.versionId)) latestReview.set(r.versionId, r);

    const group = (type: string, label: string, required: boolean): DocumentGroupDto => {
      const dtos = versions
        .filter((v) => v.documentType === type)
        .map((v) => {
          const dto = this.toDto(v, latestReview.get(v.id) ?? null);
          const c = type === 'proof_of_income' ? checks.get(v.id) : undefined;
          if (c) {
            dto.incomeCheck = {
              outcome: c.outcome as IncomeCheckOutcome,
              statedMonthlyIncome: c.statedMonthlyIncome,
              declaredMonthlyIncome: c.declaredMonthlyIncome,
              difference: c.difference,
              tolerancePercent: c.tolerancePercent,
              simulated: true,
              checkedAt: c.createdAt.toISOString(),
            };
          }
          return dto;
        });
      const last = dtos[dtos.length - 1] ?? null;
      return { documentType: type as DocumentType, label, required, status: rowStatus(last, last?.review ?? null), versions: dtos };
    };
    const required = reqs.map((r) => group(r.documentType, r.label, true));
    const requiredTypes = new Set(reqs.map((r) => r.documentType));
    const extra = new Set<string>();
    for (const v of versions) if (!requiredTypes.has(v.documentType)) extra.add(v.documentType);
    const additional = DOCUMENT_TYPES.filter((t) => extra.has(t)).map((t) => group(t, DOCUMENT_TYPE_LABELS[t], false));
    return {
      checklistVersion: reqs[0]?.checklistVersion ?? (await this.checklistFor(app, m)).version,
      required,
      additional,
      verified: required.filter((g) => g.status === 'verified').length,
      total: required.length,
    };
  }

  async upload(user: AuthUser, applicationId: string, body: UploadDocumentRequest): Promise<DocumentVersionDto> {
    const app = await this.visibleCase(user, applicationId);
    if (!can(user.role, 'upload_document')) throw new ForbiddenException('Only a loan officer can upload documents.');
    this.requireOpen(app);

    const bytes = decodeBase64(body.contentBase64);
    const bad = (message: string) => new ValidationFailedException([{ field: 'contentBase64', message }]);
    if (!bytes || bytes.length === 0) throw bad('The file must be valid, non-empty base64.');
    if (bytes.length > MAX_DOCUMENT_BYTES) throw bad('The file is larger than 5 MiB.');
    const mediaType = sniffMediaType(bytes);
    if (!mediaType) throw bad('Only PDF, JPEG and PNG files are accepted.');
    const fileName = sanitizeFileName(body.fileName);
    const status = app.status as ApplicationStatus;
    const name = (await this.dataSource.manager.findOneBy(UserEntity, { id: user.id }))?.fullName ?? user.username;
    const actor = { type: 'user' as const, id: user.id, name };
    const refusal = (action: string) =>
      this.dataSource.transaction((m) =>
        this.history.append(m, { tenantId: app.tenantId, applicationId: app.id, actor, action, fromStatus: status, toStatus: status, note: { documentType: body.documentType }, simulated: true }),
      );

    await this.pinned(app);
    let verdict: VirusScanResult;
    try {
      verdict = await this.integration.call('virus_scan', () => this.scan.scan(bytes), parseVirusScanResult);
    } catch (e) {
      if (!(e instanceof PortUnavailableError)) throw e;
      await refusal('document_upload_failed');
      throw new ServiceUnavailableException(`The upload was not stored: ${SCAN_NOTE} could not be reached. Try again later.`);
    }
    if (verdict.verdict === 'infected') {
      await refusal('document_upload_refused');
      throw new UnprocessableEntityException(`The file was refused by ${SCAN_NOTE}: it looks infected, so nothing was stored.`);
    }

    const saved = await this.dataSource.transaction(async (m) => {
      const locked = await m.getRepository(ApplicationEntity).createQueryBuilder('a').setLock('pessimistic_write').where('a.id = :id', { id: app.id }).getOne();
      if (!locked) throw new NotFoundException('That application does not exist.');
      this.requireOpen(locked);
      const max = await m
        .createQueryBuilder(DocumentVersionEntity, 'v')
        .select('MAX(v.version)', 'max')
        .where('v.applicationId = :a AND v.documentType = :t', { a: app.id, t: body.documentType })
        .getRawOne<{ max: number | null }>();
      const years = (await m.query(`SELECT years FROM document_retention_rules WHERE document_type = $1`, [body.documentType]))[0]?.years as number | undefined;
      // No silent default: a missing retention rule is a configuration fault and must be visible (LND-DOC-006).
      if (!years) throw new Error(`No retention rule is seeded for document type ${body.documentType}`);
      const stored = await this.storage.put({ tenantId: app.tenantId, applicationId: app.id, content: bytes }, m);
      const now = new Date();
      const version = await m.save(
        m.create(DocumentVersionEntity, {
          tenantId: app.tenantId,
          applicationId: app.id,
          documentType: body.documentType,
          version: (max?.max ?? 0) + 1,
          fileName,
          mediaType,
          sizeBytes: stored.sizeBytes,
          sha256: stored.sha256,
          storageKey: stored.storageKey,
          scanVerdict: 'clean',
          scanSimulated: true,
          uploadedBy: user.id,
          uploadedByName: name,
          retainUntil: retainUntil(now, years),
        }),
      );
      await this.history.append(m, {
        tenantId: app.tenantId,
        applicationId: app.id,
        actor,
        action: 'document_uploaded',
        fromStatus: locked.status as ApplicationStatus,
        toStatus: locked.status as ApplicationStatus,
        note: { documentType: body.documentType, version: version.version },
        simulated: true,
      });
      return version;
    });
    await this.hooks.run({ applicationId: app.id, versionId: saved.id, documentType: saved.documentType, mediaType: saved.mediaType, storageKey: saved.storageKey });
    return this.toDto(saved, null);
  }

  async content(user: AuthUser, applicationId: string, versionId: string): Promise<DocumentContentDto> {
    const app = await this.visibleCase(user, applicationId);
    const v = await this.version(app, versionId);
    const bytes = await this.storage.get(v.storageKey);
    return { contentBase64: Buffer.from(bytes).toString('base64'), sha256: v.sha256, mediaType: v.mediaType as DocumentMediaType, fileName: v.fileName };
  }

  private async version(app: ApplicationEntity, versionId: string, m: EntityManager = this.dataSource.manager): Promise<DocumentVersionEntity> {
    const v = UUID.test(versionId) ? await m.findOneBy(DocumentVersionEntity, { id: versionId, applicationId: app.id }) : null;
    if (!v) throw new NotFoundException('That document version does not exist.');
    return v;
  }

  async review(user: AuthUser, applicationId: string, versionId: string, body: ReviewDocumentRequest): Promise<DocumentVersionDto> {
    const app = await this.visibleCase(user, applicationId);
    if (!can(user.role, 'review_document')) throw new ForbiddenException('Only a loan officer can review documents.');
    const target = await this.version(app, versionId);
    const name = (await this.dataSource.manager.findOneBy(UserEntity, { id: user.id }))?.fullName ?? user.username;
    if (body.decision === 'rejected' && (body.reason ?? '').trim().length < 10) {
      throw new ValidationFailedException([{ field: 'reason', message: 'A rejection needs a reason of at least 10 characters.' }]);
    }
    const review = await this.dataSource.transaction(async (m) => {
      const locked = await m.getRepository(ApplicationEntity).createQueryBuilder('a').setLock('pessimistic_write').where('a.id = :id', { id: app.id }).getOne();
      if (!locked) throw new NotFoundException('That application does not exist.');
      this.requireOpen(locked);
      const latest = await m
        .createQueryBuilder(DocumentVersionEntity, 'v')
        .select('MAX(v.version)', 'max')
        .where('v.applicationId = :a AND v.documentType = :t', { a: app.id, t: target.documentType })
        .getRawOne<{ max: number }>();
      if (latest?.max !== target.version) throw new ConflictException('Only the latest version of a document can be reviewed.');
      const reason = body.decision === 'rejected' ? body.reason!.trim() : null;
      const saved = await m.save(
        m.create(DocumentReviewEntity, { tenantId: app.tenantId, applicationId: app.id, versionId: target.id, decision: body.decision, reason, reviewerId: user.id, reviewerName: name }),
      );
      await this.history.append(m, {
        tenantId: app.tenantId,
        applicationId: app.id,
        actor: { type: 'user', id: user.id, name },
        action: body.decision === 'verified' ? 'document_verified' : 'document_rejected',
        fromStatus: locked.status as ApplicationStatus,
        toStatus: locked.status as ApplicationStatus,
        note: { documentType: target.documentType, version: target.version, ...(reason ? { reason } : {}) },
        simulated: true,
      });
      return saved;
    });
    return this.toDto(target, review);
  }
}
