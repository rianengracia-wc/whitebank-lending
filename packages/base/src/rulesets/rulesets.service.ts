import { ConflictException, ForbiddenException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { DataSource, type EntityManager } from 'typeorm';
import { RULESET_NEW_APPLICATIONS_NOTE, ValidationFailedException, can, diffRuleSets, validateDraftChanges } from '@whitebank/core';
import type {
  AuthUser,
  EditableRuleSet,
  RuleSetChangeAction,
  RuleSetChangeLogDto,
  RuleSetConfig,
  RuleSetDetailDto,
  RuleSetStatus,
  RuleSetVersionDto,
} from '@whitebank/core';
import { RuleSetChangeLogEntity, RuleSetVersionEntity } from '../entities';
import { TENANT_ID } from '../seed-data';

const editable = (config: RuleSetConfig): EditableRuleSet => ({ bands: config.bands, authorityLimits: config.authorityLimits ?? {} });

/**
 * Draft, review, publish and rollback of the rule set under maker-checker (LND-DEC-003, LND-PC-005, ADR-003 R2).
 * Every change locks the tenant's product row first, so changes run one after the other: a second approval of the
 * same version waits, then finds it Published and gets 409, and there is never a moment with two or no Published
 * version. Nothing here edits a saved config except an edit of a Draft, and nothing deletes a version.
 */
@Injectable()
export class RuleSetsService {
  constructor(@Inject(DataSource) private readonly dataSource: DataSource) {}

  private guard(user: AuthUser): void {
    if (!can(user.role, 'manage_rulesets')) throw new ForbiddenException('Only a credit risk manager or tenant administrator can manage rule sets.');
  }

  /** shortcut: one product per tenant in the MVP, so this locks the first; lock per product when more are added. */
  private async lockProduct(m: EntityManager): Promise<string> {
    const rows: { id: string }[] = await m.query(`SELECT id FROM products WHERE tenant_id = $1 ORDER BY id LIMIT 1 FOR UPDATE`, [TENANT_ID]);
    if (!rows[0]) throw new NotFoundException('There is no product.');
    return rows[0].id;
  }

  private async load(m: EntityManager, id: string): Promise<RuleSetVersionEntity> {
    const row = await m.findOneBy(RuleSetVersionEntity, { id, tenantId: TENANT_ID });
    if (!row) throw new NotFoundException('Rule-set version not found.');
    return row;
  }

  private published(m: EntityManager, productId: string): Promise<RuleSetVersionEntity> {
    return m.findOneByOrFail(RuleSetVersionEntity, { productId, status: 'published' });
  }

  private async approverIds(m: EntityManager): Promise<Set<string>> {
    const rows: { id: string }[] = await m.query(`SELECT id FROM users WHERE tenant_id = $1 AND role = 'approver'`, [TENANT_ID]);
    return new Set(rows.map((r) => r.id));
  }

  private async nextVersion(m: EntityManager, productId: string): Promise<string> {
    const [row]: { n: number | null }[] = await m.query(
      `SELECT max(substring(version from 2)::int) AS n FROM ruleset_versions WHERE product_id = $1 AND version ~ '^v[0-9]+$'`,
      [productId],
    );
    return `v${(row?.n ?? 0) + 1}`;
  }

  private log(m: EntityManager, versionId: string, action: RuleSetChangeAction, actor: AuthUser, note: string | null = null) {
    return m.insert(RuleSetChangeLogEntity, { tenantId: TENANT_ID, rulesetVersionId: versionId, action, actorId: actor.id, note });
  }

  private async insertDraft(m: EntityManager, productId: string, base: RuleSetVersionEntity, groups: EditableRuleSet, user: AuthUser): Promise<RuleSetVersionEntity> {
    const version = await this.nextVersion(m, productId);
    const config: RuleSetConfig = { ...(base.config as RuleSetConfig), version, ...groups };
    return m.save(
      RuleSetVersionEntity,
      m.create(RuleSetVersionEntity, { tenantId: TENANT_ID, productId, version, config, status: 'draft', draftedBy: user.id, basedOnVersion: base.version }),
    );
  }

  async list(user: AuthUser): Promise<RuleSetVersionDto[]> {
    this.guard(user);
    const m = this.dataSource.manager;
    return this.dtos(m, await m.find(RuleSetVersionEntity, { where: { tenantId: TENANT_ID }, order: { createdAt: 'DESC', id: 'DESC' } }));
  }

  async get(user: AuthUser, id: string): Promise<RuleSetDetailDto> {
    this.guard(user);
    const m = this.dataSource.manager;
    const row = await this.load(m, id);
    const [dto] = await this.dtos(m, [row]);
    const published = await m.findOneBy(RuleSetVersionEntity, { productId: row.productId, status: 'published' });
    const diff = published && published.id !== row.id ? diffRuleSets(editable(published.config as RuleSetConfig), editable(row.config as RuleSetConfig)) : [];
    return { ...dto, diff, note: RULESET_NEW_APPLICATIONS_NOTE };
  }

  async createDraft(user: AuthUser, body: unknown): Promise<RuleSetVersionDto> {
    this.guard(user);
    return this.dataSource.transaction(async (m) => {
      const productId = await this.lockProduct(m);
      const base = await this.published(m, productId);
      const checked = validateDraftChanges(body ?? {}, editable(base.config as RuleSetConfig), await this.approverIds(m));
      if (!checked.ok) throw new ValidationFailedException(checked.errors);
      const draft = await this.insertDraft(m, productId, base, checked.value, user);
      await this.log(m, draft.id, 'draft', user);
      return (await this.dtos(m, [draft]))[0];
    });
  }

  async edit(user: AuthUser, id: string, body: unknown): Promise<RuleSetVersionDto> {
    this.guard(user);
    return this.dataSource.transaction(async (m) => {
      await this.lockProduct(m);
      const row = await this.load(m, id);
      if (row.draftedBy !== user.id) throw new ForbiddenException('Only the maker can edit this draft.');
      if (row.status !== 'draft') throw new ConflictException('Only a Draft can be edited.');
      const checked = validateDraftChanges(body, editable(row.config as RuleSetConfig), await this.approverIds(m));
      if (!checked.ok) throw new ValidationFailedException(checked.errors);
      row.config = { ...(row.config as RuleSetConfig), ...checked.value };
      await m.save(row);
      await this.log(m, row.id, 'edit', user);
      return (await this.dtos(m, [row]))[0];
    });
  }

  async submit(user: AuthUser, id: string): Promise<RuleSetVersionDto> {
    this.guard(user);
    return this.dataSource.transaction(async (m) => {
      await this.lockProduct(m);
      const row = await this.load(m, id);
      if (row.draftedBy !== user.id) throw new ForbiddenException('Only the maker can submit this draft for review.');
      if (row.status !== 'draft') throw new ConflictException('Only a Draft can be submitted for review.');
      row.status = 'in_review';
      row.rejectionReason = null;
      await m.save(row);
      await this.log(m, row.id, 'submit', user);
      return (await this.dtos(m, [row]))[0];
    });
  }

  async reject(user: AuthUser, id: string, body: unknown): Promise<RuleSetVersionDto> {
    this.guard(user);
    const raw = (body as { reason?: unknown } | null)?.reason;
    const reason = typeof raw === 'string' ? raw.trim() : '';
    if (!reason || reason.length > 500) throw new ValidationFailedException([{ field: 'reason', message: 'is required and at most 500 characters' }]);
    return this.dataSource.transaction(async (m) => {
      await this.lockProduct(m);
      const row = await this.load(m, id);
      if (row.status !== 'in_review') throw new ConflictException('Only a version In review can be rejected.');
      if (row.draftedBy === user.id) throw new ForbiddenException('The maker cannot review their own version.');
      row.status = 'draft';
      row.rejectionReason = reason;
      await m.save(row);
      await this.log(m, row.id, 'reject', user, reason);
      return (await this.dtos(m, [row]))[0];
    });
  }

  /** The checker publishes. The maker-is-not-checker rule is enforced here, inside the transaction (ADR-003 R2). */
  async approve(user: AuthUser, id: string): Promise<RuleSetVersionDto> {
    this.guard(user);
    return this.dataSource.transaction(async (m) => {
      const productId = await this.lockProduct(m);
      const row = await this.load(m, id);
      if (row.status !== 'in_review') throw new ConflictException('Only a version In review can be approved and published.');
      if (row.draftedBy === user.id) throw new ForbiddenException('The maker cannot approve their own version. Ask a second user.');
      // A draft copies the Published version of its day; publishing it after another version would silently undo that one.
      const current = await this.published(m, productId);
      if (row.basedOnVersion !== current.version) {
        throw new ConflictException(`This version was drafted from ${row.basedOnVersion ?? 'an earlier version'}, but ${current.version} is now Published. Create a new draft from the Published version.`);
      }
      await m.update(RuleSetVersionEntity, { productId, status: 'published' }, { status: 'archived' });
      row.status = 'published';
      row.approvedBy = user.id;
      row.publishedAt = new Date();
      await m.save(row);
      await this.log(m, row.id, 'publish', user);
      return (await this.dtos(m, [row]))[0];
    });
  }

  /** A rollback is a new Draft holding an earlier version's values; it is reviewed like any other. */
  async rollback(user: AuthUser, id: string): Promise<RuleSetVersionDto> {
    this.guard(user);
    return this.dataSource.transaction(async (m) => {
      const productId = await this.lockProduct(m);
      const target = await this.load(m, id);
      if (target.status === 'published') throw new ConflictException('That version is already the Published one.');
      if (target.status !== 'archived') throw new ConflictException('Only an Archived version can be rolled back to.');
      const base = await this.published(m, productId);
      const draft = await this.insertDraft(m, productId, base, editable(target.config as RuleSetConfig), user);
      await this.log(m, draft.id, 'rollback', user, `Rolled back to ${target.version}`);
      return (await this.dtos(m, [draft]))[0];
    });
  }

  async changeLog(user: AuthUser): Promise<RuleSetChangeLogDto[]> {
    this.guard(user);
    const rows: { id: string; version: string; action: RuleSetChangeAction; actor_id: string; actor_name: string; at: Date; note: string | null }[] =
      await this.dataSource.query(
        `SELECT l.id, v.version, l.action, l.actor_id, u.full_name AS actor_name, l.created_at AS at, l.note
         FROM ruleset_change_log l JOIN ruleset_versions v ON v.id = l.ruleset_version_id JOIN users u ON u.id = l.actor_id
         WHERE l.tenant_id = $1 ORDER BY l.created_at ASC, l.id ASC`,
        [TENANT_ID],
      );
    return rows.map((r) => ({ id: r.id, version: r.version, action: r.action, actorId: r.actor_id, actorName: r.actor_name, at: r.at.toISOString(), note: r.note }));
  }

  private async dtos(m: EntityManager, rows: RuleSetVersionEntity[]): Promise<RuleSetVersionDto[]> {
    const ids = [...new Set(rows.flatMap((r) => [r.draftedBy, r.approvedBy]).filter((x): x is string => !!x))];
    const names = new Map<string, string>();
    if (ids.length) for (const u of (await m.query(`SELECT id, full_name FROM users WHERE id = ANY($1)`, [ids])) as { id: string; full_name: string }[]) names.set(u.id, u.full_name);
    return rows.map((r) => ({
      id: r.id,
      version: r.version,
      status: r.status as RuleSetStatus,
      ...editable(r.config as RuleSetConfig),
      basedOnVersion: r.basedOnVersion,
      draftedBy: r.draftedBy,
      draftedByName: r.draftedBy ? (names.get(r.draftedBy) ?? null) : null,
      approvedBy: r.approvedBy,
      approvedByName: r.approvedBy ? (names.get(r.approvedBy) ?? null) : null,
      publishedAt: r.publishedAt ? r.publishedAt.toISOString() : null,
      rejectionReason: r.rejectionReason,
      createdAt: r.createdAt.toISOString(),
    }));
  }
}
