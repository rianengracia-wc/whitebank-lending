import { ConflictException, ForbiddenException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import {
  ALL_CONSENT_TYPES,
  BLOCKING_CONSENTS,
  CLOSED_STATUSES,
  CONSENT_BLOCKED_ACTIONS,
  CONSENT_LABELS,
  CONSENT_RECORD_LIMIT,
  REVOCABLE_CONSENTS,
  TEXT_NOT_ON_FILE,
  ValidationFailedException,
  can,
  type AnyConsentType,
  type ApplicationStatus,
  type AuthUser,
  type ConsentRecordDto,
  type ConsentRecordsDto,
  type ConsentRecordsQuery,
  type ConsentViewDto,
  type ConsentsDto,
  type RuleSetConfig,
} from '@whitebank/core';
import { DataSource, In, type EntityManager } from 'typeorm';
import { ApplicationsService } from '../applications';
import { ComplianceService } from '../compliance';
import {
  ApplicationConsentEntity,
  ApplicationEntity,
  ComplianceEscalationEntity,
  ConsentEventEntity,
  ConsentTextEntity,
  RuleSetVersionEntity,
  UserEntity,
} from '../entities';
import { HISTORY_SERVICE, type IHistoryService } from '../history';
import { statusOf, trailOf, type ConsentEventRow, type F1ConsentRow } from './consent-state';

const CHANNEL = 'staff';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const isType = (t: string): t is AnyConsentType => (ALL_CONSENT_TYPES as readonly string[]).includes(t);
const label = (t: AnyConsentType): string => CONSENT_LABELS[t].toLowerCase();

/**
 * Consent management (LND-CMP-001): versioned texts, the view, grant and re-grant, revoke, and the guard that stops
 * the forward actions while credit check or data processing is revoked. F1's consent rows are never written here;
 * every change is an append-only event with its history entry in one transaction (ADR-005).
 */
@Injectable()
export class ConsentsService {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    @Inject(HISTORY_SERVICE) private readonly history: IHistoryService,
    private readonly applications: ApplicationsService,
    private readonly compliance: ComplianceService,
  ) {}

  /** The consents of a case the caller may open (404 or 403 follow the case itself, via ApplicationsService). */
  async view(user: AuthUser, id: string): Promise<ConsentsDto> {
    await this.applications.get(user, id);
    return this.build(this.dataSource.manager, id);
  }

  async grant(user: AuthUser, id: string, typeParam: string): Promise<ConsentsDto> {
    if (!can(user.role, 'grant_consent')) throw new ForbiddenException('Only a loan officer can grant a consent.');
    const type = this.knownType(typeParam);
    await this.dataSource.transaction(async (m) => {
      const app = await this.lock(m, id);
      await this.compliance.assertWritable(m, id);
      if (!REVOCABLE_CONSENTS.includes(type)) {
        throw new ConflictException('The terms consent is part of the application and cannot be granted or revoked here.');
      }
      const { status } = await this.current(m, id, type);
      if (status === 'active') throw new ConflictException(`The ${label(type)} consent is already active.`);
      const termsVersion = await this.versionInForce(m, app);
      await m.insert(ConsentEventEntity, { tenantId: app.tenantId, applicationId: id, type, action: 'granted', termsVersion, channel: CHANNEL, actorId: user.id, reason: null });
      await this.history.append(m, {
        tenantId: app.tenantId,
        applicationId: id,
        actor: { type: 'user', id: user.id, name: await this.actorName(m, user) },
        action: 'grant_consent',
        fromStatus: app.status as ApplicationStatus,
        toStatus: app.status as ApplicationStatus,
        note: { type, termsVersion, regrant: status === 'revoked' },
      });
    });
    return this.build(this.dataSource.manager, id);
  }

  async revoke(user: AuthUser, id: string, typeParam: string, rawReason: string): Promise<ConsentsDto> {
    if (!can(user.role, 'revoke_consent')) throw new ForbiddenException('Only a loan officer can revoke a consent.');
    const type = this.knownType(typeParam);
    const reason = (rawReason ?? '').trim();
    if (reason.length < 3 || reason.length > 500) {
      throw new ValidationFailedException([{ field: 'reason', message: 'Give a reason of 3 to 500 characters.' }]);
    }
    await this.dataSource.transaction(async (m) => {
      const app = await this.lock(m, id);
      await this.compliance.assertWritable(m, id);
      if (!REVOCABLE_CONSENTS.includes(type)) {
        throw new ConflictException('The terms consent cannot be revoked: it is the basis of the loan contract.');
      }
      const { status, termsVersion } = await this.current(m, id, type);
      if (status === 'revoked') throw new ConflictException(`The ${label(type)} consent is already revoked.`);
      if (status === 'not_given') throw new ConflictException(`The ${label(type)} consent was never given, so there is nothing to revoke.`);
      await m.insert(ConsentEventEntity, { tenantId: app.tenantId, applicationId: id, type, action: 'revoked', termsVersion: termsVersion!, channel: CHANNEL, actorId: user.id, reason });
      await this.history.append(m, {
        tenantId: app.tenantId,
        applicationId: id,
        actor: { type: 'user', id: user.id, name: await this.actorName(m, user) },
        action: 'revoke_consent',
        fromStatus: app.status as ApplicationStatus,
        toStatus: app.status as ApplicationStatus,
        note: { type, termsVersion, reason },
      });
    });
    return this.build(this.dataSource.manager, id);
  }

  /**
   * Called inside the transaction of each forward action, after the row lock, beside `assertWritable`. A closed case
   * is never blocked, so a booking replay on a Booked loan stays idempotent (ADR-004). Marketing and data sharing
   * never block.
   */
  async assertNotRevoked(m: EntityManager, app: Pick<ApplicationEntity, 'id' | 'status'>): Promise<void> {
    if (CLOSED_STATUSES.includes(app.status as ApplicationStatus)) return;
    const rows: { type: AnyConsentType; action: string }[] = await m.query(
      `SELECT DISTINCT ON (type) type, action FROM consent_events
        WHERE application_id = $1 AND type = ANY($2) ORDER BY type, created_at DESC, id`,
      [app.id, [...BLOCKING_CONSENTS]],
    );
    const revoked = rows.filter((r) => r.action === 'revoked').map((r) => label(r.type));
    if (revoked.length > 0) {
      throw new ConflictException(`Consent revoked: ${revoked.join(' and ')}. This action is blocked until the consent is granted again.`);
    }
  }

  // shortcut: no tenant_id predicate, one tenant and a demo-sized data set (A14); add it with S10 reports.
  /**
   * With no `limit` the answer is the first CONSENT_RECORD_LIMIT records, as before; with `limit` the whole filtered set
   * is paged. `total` counts the filtered set either way and equals X-Total-Count (AC-S14A-07).
   */
  async records(query: ConsentRecordsQuery): Promise<ConsentRecordsDto> {
    const args: unknown[] = [];
    const where: string[] = [];
    if (query.status) where.push(`r.status = $${args.push(query.status)}`);
    if (query.type) where.push(`r.type = $${args.push(query.type)}`);
    const offset = query.offset ?? 0;
    const limit = query.limit ?? CONSENT_RECORD_LIMIT;
    const cases = `(
         SELECT a.id AS application_id, p.name AS applicant_name, k.type,
                CASE WHEN l.action = 'revoked' THEN 'revoked' ELSE 'active' END AS status,
                COALESCE(l.terms_version, f.terms_version) AS terms_version,
                COALESCE(l.channel, f.channel) AS channel,
                COALESCE(l.created_at, f.granted_at) AS changed_at,
                COALESCE(lu.full_name, cu.full_name) AS changed_by,
                CASE WHEN l.action = 'revoked' THEN l.reason END AS reason
           FROM (SELECT application_id, type FROM application_consents UNION SELECT application_id, type FROM consent_events) k
           JOIN applications a ON a.id = k.application_id
           JOIN applicants p ON p.id = a.applicant_id
           LEFT JOIN users cu ON cu.id = a.created_by
           LEFT JOIN application_consents f ON f.application_id = k.application_id AND f.type = k.type
           LEFT JOIN LATERAL (
             SELECT e.* FROM consent_events e WHERE e.application_id = k.application_id AND e.type = k.type
              ORDER BY e.created_at DESC, e.id LIMIT 1) l ON true
           LEFT JOIN users lu ON lu.id = l.actor_id
       ) r ${where.length ? `WHERE ${where.join(' AND ')}` : ''}`;
    const rows: {
      application_id: string;
      applicant_name: string;
      type: AnyConsentType;
      status: 'active' | 'revoked';
      terms_version: string;
      channel: string;
      changed_at: Date;
      changed_by: string | null;
      reason: string | null;
      total: string;
    }[] = await this.dataSource.query(
      `SELECT r.*, count(*) OVER() AS total FROM ${cases}
       ORDER BY r.changed_at DESC, r.application_id, r.type LIMIT $${args.length + 1}::bigint OFFSET $${args.length + 2}::bigint`,
      [...args, limit, offset],
    );
    const records: ConsentRecordDto[] = rows.map((r) => ({
      applicationId: r.application_id,
      applicantName: r.applicant_name,
      type: r.type,
      status: r.status,
      termsVersion: r.terms_version,
      channel: r.channel,
      changedAt: new Date(r.changed_at).toISOString(),
      changedBy: r.changed_by,
      reason: r.reason,
    }));
    if (rows.length > 0) return { records, total: Number(rows[0].total) };
    // A window past the end has no row to carry count(*) OVER(): one count over the same set gives the true total.
    if (offset === 0) return { records, total: 0 };
    const [{ n }]: { n: string }[] = await this.dataSource.query(`SELECT count(*) AS n FROM ${cases}`, args);
    return { records, total: Number(n) };
  }

  private knownType(t: string): AnyConsentType {
    if (!isType(t)) throw new NotFoundException('That consent type does not exist.');
    return t;
  }

  /** Locks the application row for the rest of the transaction (SELECT ... FOR UPDATE). */
  private async lock(m: EntityManager, id: string): Promise<ApplicationEntity> {
    const app = UUID.test(id)
      ? await m.getRepository(ApplicationEntity).createQueryBuilder('a').setLock('pessimistic_write').where('a.id = :id', { id }).getOne()
      : null;
    if (!app) throw new NotFoundException('That application does not exist.');
    return app;
  }

  /** The terms version in force: the newest rule set of the product, the same source F1 uses at intake. */
  private async versionInForce(m: EntityManager, app: ApplicationEntity): Promise<string> {
    const rs = await m.findOneOrFail(RuleSetVersionEntity, { where: { productId: app.productId }, order: { createdAt: 'DESC', version: 'DESC' } });
    return (rs.config as RuleSetConfig).termsVersion;
  }

  private async actorName(m: EntityManager, user: AuthUser): Promise<string> {
    return (await m.findOneBy(UserEntity, { id: user.id }))?.fullName ?? user.username;
  }

  private async rows(m: EntityManager, id: string) {
    const app = await m.findOneByOrFail(ApplicationEntity, { id });
    const f1Rows = await m.findBy(ApplicationConsentEntity, { applicationId: id });
    const events = await m.find(ConsentEventEntity, { where: { applicationId: id }, order: { createdAt: 'ASC', id: 'ASC' } });
    // Only the people who appear in this case, not the whole users table.
    const people = [...new Set([app.createdBy, ...events.map((e) => e.actorId)])];
    const names = new Map((await m.findBy(UserEntity, { id: In(people) })).map((u) => [u.id, u.fullName]));
    const f1 = new Map<string, F1ConsentRow>(
      f1Rows.map((c) => [c.type, { grantedAt: c.grantedAt, termsVersion: c.termsVersion, channel: c.channel, actorName: names.get(app.createdBy) ?? null }]),
    );
    const byType = new Map<string, ConsentEventRow[]>();
    for (const e of events) {
      const row: ConsentEventRow = { action: e.action, termsVersion: e.termsVersion, channel: e.channel, actorName: names.get(e.actorId) ?? null, reason: e.reason, createdAt: e.createdAt };
      byType.set(e.type, [...(byType.get(e.type) ?? []), row]);
    }
    return { f1, byType };
  }

  /** Status and the version a consent was recorded under, read inside the caller's transaction. */
  private async current(m: EntityManager, id: string, type: AnyConsentType) {
    const { f1, byType } = await this.rows(m, id);
    const events = byType.get(type) ?? [];
    const last = events[events.length - 1];
    return { status: statusOf(f1.get(type), events), termsVersion: last?.termsVersion ?? f1.get(type)?.termsVersion ?? null };
  }

  private async build(m: EntityManager, id: string): Promise<ConsentsDto> {
    const { f1, byType } = await this.rows(m, id);
    const escalated = await m.existsBy(ComplianceEscalationEntity, { applicationId: id });
    const texts = new Map((await m.findBy(ConsentTextEntity, {})).map((t) => [`${t.type}|${t.version}`, t]));
    const consents: ConsentViewDto[] = ALL_CONSENT_TYPES.map((type) => {
      const events = byType.get(type) ?? [];
      const first = f1.get(type);
      const status = statusOf(first, events);
      const trail = trailOf(first, events);
      const last = trail[trail.length - 1];
      const revocable = REVOCABLE_CONSENTS.includes(type);
      const text = last ? texts.get(`${type}|${last.termsVersion}`) : undefined;
      const available = status === 'active' ? (revocable ? 'revoke' : null) : revocable ? 'grant' : null;
      return {
        type,
        status,
        revocable,
        availableAction: escalated ? null : available,
        termsVersion: last?.termsVersion ?? null,
        text: last ? (text?.text ?? TEXT_NOT_ON_FILE) : null,
        simulated: text?.simulated ?? false,
        channel: last?.channel ?? null,
        changedAt: last?.at ?? null,
        trail,
      };
    });
    const blockedBy = consents.filter((c) => c.status === 'revoked' && BLOCKING_CONSENTS.includes(c.type)).map((c) => c.type);
    return { consents, blocks: blockedBy.length > 0 ? [...CONSENT_BLOCKED_ACTIONS] : [], blockedBy };
  }
}
