import { ConflictException, ForbiddenException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { DataSource, type EntityManager } from 'typeorm';
import {
  RULESET_NEW_APPLICATIONS_NOTE,
  TEST_RUN_NOT_RUN_REASON,
  ValidationFailedException,
  can,
  compareDecision,
  diffRuleSets,
  hasChanges,
  summariseTestRun,
  testRunNote,
  toTestRunResult,
  validateDraftChanges,
} from '@whitebank/core';
import type {
  ApproverDto,
  AuthUser,
  EditableRuleSet,
  RuleSetChangeAction,
  RuleSetChangeLogDto,
  ChangeLogQuery,
  Paged,
  RuleSetConfig,
  DecisionBand,
  DecisionInputs,
  DecisionOutcome,
  RuleSetDetailDto,
  RuleSetTestRunDto,
  TestRunResult,
  TestRunRow,
  RuleSetStatus,
  RuleSetVersionDto,
} from '@whitebank/core';
import { RuleSetChangeLogEntity, RuleSetVersionEntity } from '../entities';
import { decide } from '../decisioning/rules/decide';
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

  /** The database clock, so every date check here agrees with the one intake uses. */
  private async clock(m: EntityManager): Promise<Date> {
    const [row]: { now: Date }[] = await m.query(`SELECT clock_timestamp() AS now`);
    return row.now;
  }

  /** The newest approved version, in force or scheduled: the one a new draft follows and the one a stale draft is checked against. */
  private latestApproved(m: EntityManager, productId: string): Promise<RuleSetVersionEntity> {
    return m.findOneOrFail(RuleSetVersionEntity, { where: { productId, status: 'published' }, order: { effectiveFrom: 'DESC' } });
  }

  /** The Published version with the latest effective date that is not after `now`: the one that decides new applications. */
  private inForce(m: EntityManager, productId: string, now: Date): Promise<RuleSetVersionEntity | null> {
    return m
      .createQueryBuilder(RuleSetVersionEntity, 'r')
      .where(`r.productId = :productId AND r.status = 'published' AND r.effectiveFrom <= :now`, { productId, now })
      .orderBy('r.effectiveFrom', 'DESC')
      .getOne();
  }

  private async approverIds(m: EntityManager): Promise<Set<string>> {
    const rows: { id: string }[] = await m.query(`SELECT id FROM users WHERE tenant_id = $1 AND role = 'approver'`, [TENANT_ID]);
    return new Set(rows.map((r) => r.id));
  }

  /** A version must hold valid bands and limits at every step forward (rollback, submit, approve), not only when drafted. */
  private async assertValid(m: EntityManager, groups: EditableRuleSet): Promise<void> {
    const checked = validateDraftChanges({ bands: groups.bands, authorityLimits: groups.authorityLimits }, groups, await this.approverIds(m), await this.clock(m));
    if (!checked.ok) throw new ValidationFailedException(checked.errors);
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

  private async insertDraft(m: EntityManager, productId: string, base: RuleSetVersionEntity, groups: EditableRuleSet, user: AuthUser, effectiveFrom: string | null = null): Promise<RuleSetVersionEntity> {
    const version = await this.nextVersion(m, productId);
    const config: RuleSetConfig = { ...(base.config as RuleSetConfig), version, ...groups };
    return m.save(
      RuleSetVersionEntity,
      m.create(RuleSetVersionEntity, { tenantId: TENANT_ID, productId, version, config, status: 'draft', draftedBy: user.id, basedOnVersion: base.version, effectiveFrom: effectiveFrom ? new Date(effectiveFrom) : null }),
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
    const latest = await m.findOne(RuleSetVersionEntity, { where: { productId: row.productId, status: 'published' }, order: { effectiveFrom: 'DESC' } });
    const diff = latest && latest.id !== row.id ? diffRuleSets(editable(latest.config as RuleSetConfig), editable(row.config as RuleSetConfig)) : [];
    return { ...dto, diff, note: RULESET_NEW_APPLICATIONS_NOTE };
  }

  async createDraft(user: AuthUser, body: unknown): Promise<RuleSetVersionDto> {
    this.guard(user);
    return this.dataSource.transaction(async (m) => {
      const productId = await this.lockProduct(m);
      const base = await this.latestApproved(m, productId);
      const checked = validateDraftChanges(body ?? {}, editable(base.config as RuleSetConfig), await this.approverIds(m), await this.clock(m));
      if (!checked.ok) throw new ValidationFailedException(checked.errors);
      const draft = await this.insertDraft(m, productId, base, checked.value, user, checked.value.effectiveFrom ?? null);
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
      // An unchanged date (same instant, any ISO format) is not a new request, so it is not checked as future.
      let input = body;
      const sent = (body as { effectiveFrom?: unknown } | null)?.effectiveFrom;
      if (typeof sent === 'string' && row.effectiveFrom && Date.parse(sent) === row.effectiveFrom.getTime()) {
        const { effectiveFrom: _unchanged, ...rest } = body as Record<string, unknown>;
        input = rest;
      }
      const checked = validateDraftChanges(input, editable(row.config as RuleSetConfig), await this.approverIds(m), await this.clock(m));
      if (!checked.ok) throw new ValidationFailedException(checked.errors);
      row.config = { ...(row.config as RuleSetConfig), bands: checked.value.bands, authorityLimits: checked.value.authorityLimits };
      if (checked.value.effectiveFrom !== undefined) row.effectiveFrom = checked.value.effectiveFrom ? new Date(checked.value.effectiveFrom) : null;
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
      await this.assertValid(m, editable(row.config as RuleSetConfig));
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
      await this.assertValid(m, editable(row.config as RuleSetConfig));
      const now = await this.clock(m);
      // A draft copies the newest approved version of its day; publishing it after another version would silently undo that one.
      const latest = await this.latestApproved(m, productId);
      if (row.basedOnVersion !== latest.version) {
        throw new ConflictException(`This version was drafted from ${row.basedOnVersion ?? 'an earlier version'}, but ${latest.version} is now Published. Create a new draft from the Published version.`);
      }
      // The requested date, or the approval time when there is none or it has passed; it must come after the newest approved version's date.
      const requested = row.effectiveFrom;
      const passed = requested !== null && requested.getTime() <= now.getTime();
      const effective = requested !== null && !passed ? requested : now;
      if (latest.effectiveFrom && effective.getTime() <= latest.effectiveFrom.getTime()) {
        throw new ConflictException(`${row.version} would take effect at or before ${latest.version} (${latest.effectiveFrom.toISOString()}). Choose a later effective date.`);
      }
      row.status = 'published';
      row.approvedBy = user.id;
      row.publishedAt = now;
      row.effectiveFrom = effective;
      await m.save(row);
      await this.log(m, row.id, 'publish', user, passed ? 'The requested date had passed, so it took effect at approval' : effective > now ? `Takes effect ${effective.toISOString()}` : null);
      return (await this.dtos(m, [row]))[0];
    });
  }

  /** A rollback is a new Draft holding an earlier version's values; it is reviewed like any other. */
  async rollback(user: AuthUser, id: string): Promise<RuleSetVersionDto> {
    this.guard(user);
    return this.dataSource.transaction(async (m) => {
      const productId = await this.lockProduct(m);
      const target = await this.load(m, id);
      if (target.status === 'published') {
        const now = await this.clock(m);
        if ((await this.inForce(m, productId, now))?.id === target.id) throw new ConflictException('That version is already the Published one, in force now.');
        if (target.effectiveFrom && target.effectiveFrom.getTime() > now.getTime()) throw new ConflictException('That version is scheduled and not in force yet, so it cannot be rolled back to.');
      } else if (target.status !== 'archived') throw new ConflictException('Only an Archived version can be rolled back to.');
      await this.assertValid(m, editable(target.config as RuleSetConfig));
      const base = await this.latestApproved(m, productId);
      const draft = await this.insertDraft(m, productId, base, editable(target.config as RuleSetConfig), user);
      await this.log(m, draft.id, 'rollback', user, `Rolled back to ${target.version}`);
      return (await this.dtos(m, [draft]))[0];
    });
  }

  /**
   * LND-DEC-004: re-decides every stored decision input with this version and with the live one, and compares with the stored
   * decision. Reads inside one read-only transaction and writes nothing but a change-log row afterwards; no port is called.
   * shortcut: all records are loaded in memory, each run decides twice and logs one row, with no rate limit; page the records and
   * limit the runs when the history grows.
   */
  async testRun(user: AuthUser, id: string): Promise<RuleSetTestRunDto> {
    this.guard(user);
    const qr = this.dataSource.createQueryRunner();
    await qr.connect();
    let dto: RuleSetTestRunDto;
    let versionId: string;
    try {
      await qr.query('START TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY'); // one snapshot, so the live version and the records agree; takes no lock
      try {
        const m = qr.manager;
        const tested = await this.load(m, id);
        versionId = tested.id;
        const live = await this.inForce(m, tested.productId, await this.clock(m));
        const records: {
          application_id: string;
          applicant_name: string;
          ruleset_version: string;
          inputs: unknown;
          outcome: DecisionOutcome;
          score: number | null;
          band: DecisionBand | null;
          reason_codes: { code: string }[] | null;
        }[] = await m.query(
          `SELECT d.application_id, ap.name AS applicant_name, d.ruleset_version, d.inputs, d.outcome, d.score, d.band, d.reason_codes
           FROM decision_records d JOIN applications a ON a.id = d.application_id JOIN applicants ap ON ap.id = a.applicant_id
           WHERE a.product_id = $1 AND a.tenant_id = $2 ORDER BY d.created_at ASC, d.id ASC`,
          [tested.productId, TENANT_ID],
        );
        const rows = records.map((r): TestRunRow => {
          const stored: TestRunResult = { outcome: r.outcome, score: r.score, band: r.band, reasonCodes: (r.reason_codes ?? []).map((c) => c.code).sort() };
          const base = { applicationId: r.application_id, applicantName: r.applicant_name, storedVersion: r.ruleset_version, stored };
          try {
            const inputs = (r.inputs ?? {}) as DecisionInputs;
            const liveResult = live ? toTestRunResult(decide(inputs, live.config as RuleSetConfig)) : null;
            const testedResult = toTestRunResult(decide(inputs, tested.config as RuleSetConfig));
            const changesVsStored = compareDecision(stored, testedResult);
            const changesVsLive = liveResult ? compareDecision(liveResult, testedResult) : null;
            const status = hasChanges(changesVsStored) || hasChanges(changesVsLive) ? 'changed' : 'unchanged';
            return { ...base, live: liveResult, tested: testedResult, status, changesVsStored, changesVsLive, reason: null };
          } catch {
            // Never the raw error: it could carry applicant data from the stored inputs.
            return { ...base, live: null, tested: null, status: 'not_run', changesVsStored: null, changesVsLive: null, reason: TEST_RUN_NOT_RUN_REASON };
          }
        });
        dto = { ruleSetVersion: tested.version, inForceVersion: live?.version ?? null, simulated: true, summary: summariseTestRun(rows), rows };
      } finally {
        // a failed rollback must not hide the error that got us here; release() ends the transaction anyway
        await qr.query('ROLLBACK').catch(() => undefined);
      }
    } finally {
      await qr.release();
    }
    await this.dataSource.transaction((m) => this.log(m, versionId, 'test_run', user, testRunNote(dto.summary)));
    return dto;
  }

  /** The approvers by name, for the screen's limit list and diff (an approver id never reaches the user). */
  async approvers(user: AuthUser): Promise<ApproverDto[]> {
    this.guard(user);
    const rows: { id: string; full_name: string }[] = await this.dataSource.query(
      `SELECT id, full_name FROM users WHERE tenant_id = $1 AND role = 'approver' ORDER BY full_name, id`,
      [TENANT_ID],
    );
    return rows.map((r) => ({ id: r.id, name: r.full_name }));
  }

  async changeLog(user: AuthUser): Promise<RuleSetChangeLogDto[]> {
    return (await this.changeLogPage(user)).rows;
  }

  /** One window of the log, oldest first unless `order` is `desc`, the id as tiebreak either way (AC-S14A-02, 25). */
  async changeLogPage(user: AuthUser, query: ChangeLogQuery = {}): Promise<Paged<RuleSetChangeLogDto>> {
    this.guard(user);
    const dir = query.order === 'desc' ? 'DESC' : 'ASC';
    const [{ n }]: { n: string }[] = await this.dataSource.query(
      `SELECT count(*) AS n FROM ruleset_change_log l JOIN ruleset_versions v ON v.id = l.ruleset_version_id JOIN users u ON u.id = l.actor_id WHERE l.tenant_id = $1`,
      [TENANT_ID],
    );
    const rows: { id: string; version: string; action: RuleSetChangeAction; actor_id: string; actor_name: string; at: Date; note: string | null }[] =
      await this.dataSource.query(
        `SELECT l.id, v.version, l.action, l.actor_id, u.full_name AS actor_name, l.created_at AS at, l.note
         FROM ruleset_change_log l JOIN ruleset_versions v ON v.id = l.ruleset_version_id JOIN users u ON u.id = l.actor_id
         WHERE l.tenant_id = $1 ORDER BY l.created_at ${dir}, l.id ${dir}
         LIMIT $2::bigint OFFSET $3::bigint`,
        [TENANT_ID, query.limit ?? null, query.offset ?? null],
      );
    return {
      total: Number(n),
      rows: rows.map((r) => ({ id: r.id, version: r.version, action: r.action, actorId: r.actor_id, actorName: r.actor_name, at: r.at.toISOString(), note: r.note })),
    };
  }

  private async dtos(m: EntityManager, rows: RuleSetVersionEntity[]): Promise<RuleSetVersionDto[]> {
    const ids = [...new Set(rows.flatMap((r) => [r.draftedBy, r.approvedBy]).filter((x): x is string => !!x))];
    const now = await this.clock(m);
    const inForceIds = new Set<string>();
    for (const productId of new Set(rows.map((r) => r.productId))) {
      const current = await this.inForce(m, productId, now);
      if (current) inForceIds.add(current.id);
    }
    const names = new Map<string, string>();
    if (ids.length) for (const u of (await m.query(`SELECT id, full_name FROM users WHERE id = ANY($1)`, [ids])) as { id: string; full_name: string }[]) names.set(u.id, u.full_name);
    return rows.map((r) => ({
      id: r.id,
      version: r.version,
      // A Published version that a newer one has replaced reads as Archived; one with a date ahead stays Published (scheduled).
      status: (r.status === 'published' && !inForceIds.has(r.id) && r.effectiveFrom !== null && r.effectiveFrom.getTime() <= now.getTime() ? 'archived' : r.status) as RuleSetStatus,
      effectiveFrom: r.effectiveFrom ? r.effectiveFrom.toISOString() : null,
      inForce: inForceIds.has(r.id),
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
