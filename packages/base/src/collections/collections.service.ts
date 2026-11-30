import { HttpException, Inject, Injectable, Logger, NotFoundException, OnModuleDestroy, OnModuleInit, ServiceUnavailableException } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DELINQUENCY_FEED_PORT, parseDelinquencyFeed } from '@whitebank/contracts';
import type { DelinquencyFeedPort, DelinquencyFeedResult } from '@whitebank/contracts';
import {
  DEFAULT_TENANT_SETTINGS,
  ValidationFailedException,
  bucketFor,
  bucketLabels,
  compareMoney,
  normalizeMoney,
  tenantDate,
} from '@whitebank/core';
import type {
  AuthUser,
  CaseHistoryDto,
  CollectionCaseDetailDto,
  CollectionCaseRowDto,
  MissedInstallmentDto,
  CollectionQueueDto,
  CollectionsConfig,
  CollectionsOverviewDto,
  ContactDto,
  FeedLoadResultDto,
  LogContactBody,
  Paged,
  PageWindow,
  PromiseDto,
} from '@whitebank/core';
import { DataSource, type EntityManager } from 'typeorm';
import { TENANT_ID } from '../seed-data';
import { parseContactInput } from './contact-input';
import { checkContactRules } from './contact-rules';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DAY_MS = 24 * 60 * 60 * 1000;
const SYSTEM = { type: 'system' as const, name: 'System' };
type Actor = { type: 'user'; id: string; name: string } | typeof SYSTEM;

/** The server clock. A provider, so a test can fix the time without touching the request (the time of a contact is never the client's). */
@Injectable()
export class CollectionsClock {
  private fixed: Date | null = null;
  now(): Date {
    return this.fixed ?? new Date();
  }
  /** Tests only: pin the clock, or pass null to follow real time again. */
  set(at: Date | string | null): void {
    this.fixed = at === null ? null : new Date(at);
  }
}

const iso = (d: Date | string): string => (d instanceof Date ? d.toISOString() : new Date(d).toISOString());
/** A date column (pg returns a Date at local midnight, or a string depending on the driver setting) as YYYY-MM-DD. */
const dateOnly = (v: Date | string): string => {
  if (typeof v === 'string') return v.slice(0, 10);
  return `${v.getFullYear()}-${String(v.getMonth() + 1).padStart(2, '0')}-${String(v.getDate()).padStart(2, '0')}`;
};
const addDays = (date: string, n: number): string => {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
};

/**
 * Collections core (S8a, F7 steps 1 and 2): the feed load, buckets, queue, contact log with rules, promises to pay and the
 * case history. All data is simulated. Rules live here, in the transaction, never in the screen (ADR-003).
 */
@Injectable()
export class CollectionsService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger('CollectionsService');
  private timer: NodeJS.Timeout | undefined;

  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    @Inject(DELINQUENCY_FEED_PORT) private readonly feed: DelinquencyFeedPort,
    private readonly clock: CollectionsClock,
  ) {}

  /** The daily trigger (AC-S8A-23): off unless COLLECTIONS_DAILY_FEED=true, so tests and CI never start a timer. */
  onModuleInit(): void {
    if (process.env.COLLECTIONS_DAILY_FEED !== 'true') return;
    this.timer = setInterval(() => void this.tick().catch((e: Error) => this.logger.warn(`Daily feed load failed: ${e.constructor.name}`)), 60 * 60 * 1000);
    this.timer.unref();
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
  }

  /** Loads the feed unless a load already ran for today's tenant date. Returns whether it loaded. */
  async tick(now: Date = this.clock.now()): Promise<{ loaded: boolean }> {
    return { loaded: (await this.loadFeed(SYSTEM, now, { onlyIfNotLoadedToday: true })) !== null };
  }

  // ---- configuration and time ------------------------------------------------------------------------------------------

  private async config(m: EntityManager): Promise<CollectionsConfig> {
    const [row] = await m.query(`SELECT config FROM collections_config WHERE tenant_id = $1 ORDER BY created_at DESC, version DESC LIMIT 1`, [TENANT_ID]);
    if (!row) throw new ServiceUnavailableException('The collections configuration is not set up.');
    return row.config as CollectionsConfig;
  }

  private async zone(m: EntityManager): Promise<string> {
    const [row] = await m.query(`SELECT time_zone FROM tenant_settings WHERE tenant_id = $1 AND active ORDER BY version DESC LIMIT 1`, [TENANT_ID]);
    return row?.time_zone ?? DEFAULT_TENANT_SETTINGS.timeZone;
  }

  private async history(m: EntityManager, caseId: string, kind: string, actor: Actor, detail: unknown): Promise<void> {
    await m.query(
      `INSERT INTO collection_case_history (tenant_id, case_id, kind, actor_type, actor_name, detail) VALUES ($1,$2,$3,$4,$5,$6)`,
      [TENANT_ID, caseId, kind, actor.type, actor.name, JSON.stringify(detail)],
    );
  }

  // ---- the feed load (AC-S8A-01, 04, 05, 13, 23, 24, 25, 27) --------------------------------------------------------------

  /** The signed-in collector as a history actor (name from the users table). */
  private async actorOf(user: AuthUser): Promise<Actor> {
    const [u] = await this.dataSource.query(`SELECT full_name FROM users WHERE id = $1`, [user.id]);
    return { type: 'user', id: user.id, name: u?.full_name ?? user.username };
  }

  async loadFeedFor(user: AuthUser): Promise<FeedLoadResultDto> {
    return (await this.loadFeed(await this.actorOf(user))) as FeedLoadResultDto;
  }

  /** A feed that cannot be used changes nothing and answers 503 with a stable code (AC-S8A-27). */
  private feedUnavailable(): HttpException {
    return new HttpException({ message: 'The delinquency feed is not available right now. Nothing was changed; try loading it again later.', code: 'FEED_UNAVAILABLE' }, 503);
  }

  /**
   * Loads the feed. `onlyIfNotLoadedToday` is the daily trigger: it answers null, changing nothing, when a load already ran
   * for today's tenant date. The lock comes first and the feed is read under it, so overlapping loads cannot apply an older
   * feed after a newer one, and a failed read leaves nothing behind.
   */
  async loadFeed(actor: Actor, now: Date = this.clock.now(), opts: { onlyIfNotLoadedToday?: boolean } = {}): Promise<FeedLoadResultDto | null> {
    const zone = await this.zone(this.dataSource.manager);
    const asOf = tenantDate(now, zone);
    return this.dataSource.transaction(async (m) => {
      // One load at a time: the unique key already makes a twin load safe, this also keeps the counts and history exact.
      await m.query(`SELECT pg_advisory_xact_lock(hashtext('collections_feed_load'))`);
      if (opts.onlyIfNotLoadedToday) {
        const [done] = await m.query(`SELECT to_char(MAX(last_feed_date), 'YYYY-MM-DD') AS d FROM collection_cases WHERE tenant_id = $1`, [TENANT_ID]);
        if (done?.d === asOf) return null;
      }
      let feed: DelinquencyFeedResult;
      try {
        feed = parseDelinquencyFeed(await this.feed.getFeed(asOf));
      } catch (e) {
        // The cause (outage or malformed) is logged; no loan data and no raw reply.
        this.logger.warn(`Delinquency feed unavailable: ${e instanceof Error ? e.constructor.name : 'error'}`);
        throw this.feedUnavailable();
      }
      const config = await this.config(m);
      const existing: { id: string; account_number: string; status: string }[] = await m.query(
        `SELECT id, account_number, status FROM collection_cases WHERE tenant_id = $1`,
        [TENANT_ID],
      );
      // An empty feed while cases are open is treated as a failed feed, not as "every loan was paid": it must never cure
      // every case and keep every promise on one bad reply.
      if (feed.loans.length === 0 && existing.some((c) => c.status === 'open')) {
        this.logger.warn('Delinquency feed unavailable: empty feed while cases are open');
        throw this.feedUnavailable();
      }
      const byAccount = new Map(existing.map((c) => [c.account_number, c]));
      const result: FeedLoadResultDto = { simulated: true, asOf, opened: 0, refreshed: 0, cured: 0, promisesKept: 0, promisesBroken: 0 };

      const inFeed = new Set<string>();
      for (const loan of feed.loans) {
        inFeed.add(loan.accountNumber);
        const bucket = bucketFor(config.bucketBounds, loan.daysPastDue);
        const was = byAccount.get(loan.accountNumber);
        const figures = [loan.borrowerName, loan.daysPastDue, bucket, loan.overdueAmount, loan.outstandingBalance, loan.source, config.version, asOf];
        // jsonb goes in as text; seeded loans carry neither value.
        const booked = [loan.applicationId ?? null, loan.missedInstallments ? JSON.stringify(loan.missedInstallments) : null];
        if (!was) {
          const [created] = await m.query(
            `INSERT INTO collection_cases (tenant_id, account_number, borrower_name, days_past_due, bucket, overdue_amount, outstanding_balance, source, config_version, last_feed_date, application_id, missed_installments)
             VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) RETURNING id`,
            [TENANT_ID, loan.accountNumber, ...figures, ...booked],
          );
          byAccount.set(loan.accountNumber, { id: created.id, account_number: loan.accountNumber, status: 'open' });
          await this.history(m, created.id, 'opened', actor, {
            accountNumber: loan.accountNumber,
            bucket,
            daysPastDue: loan.daysPastDue,
            ...(loan.source === 'booked' && { source: 'booked', applicationId: loan.applicationId, missedInstallments: (loan.missedInstallments ?? []).map((i) => i.number) }),
          });
          result.opened++;
        } else {
          await m.query(
            `UPDATE collection_cases SET borrower_name=$3, days_past_due=$4, bucket=$5, overdue_amount=$6, outstanding_balance=$7, source=$8, config_version=$9,
               last_feed_date=$10, application_id=$11, missed_installments=$12, status='open', updated_at=now() WHERE tenant_id=$1 AND account_number=$2`,
            [TENANT_ID, loan.accountNumber, ...figures, ...booked],
          );
          if (was.status === 'cured') await this.history(m, was.id, 'reopened', actor, { bucket });
          result.refreshed++;
        }
      }

      for (const c of existing) {
        if (c.status === 'open' && !inFeed.has(c.account_number)) {
          await m.query(`UPDATE collection_cases SET status='cured', updated_at=now() WHERE id=$1`, [c.id]);
          await this.history(m, c.id, 'cured', actor, { accountNumber: c.account_number });
          result.cured++;
        }
      }

      // Promises: a promise whose loan left the feed is Kept; one whose date has passed on a still-delinquent loan is Broken.
      const open: { id: string; case_id: string; due: string; status: string }[] = await m.query(
        `SELECT p.id, p.case_id, to_char(p.due_date, 'YYYY-MM-DD') AS due, c.status
         FROM collection_promises p JOIN collection_cases c ON c.id = p.case_id WHERE p.tenant_id = $1 AND p.status = 'open'`,
        [TENANT_ID],
      );
      for (const p of open) {
        const next = p.status === 'cured' ? 'kept' : p.due < asOf ? 'broken' : null;
        if (!next) continue;
        await m.query(`UPDATE collection_promises SET status=$2, resolved_at=$3 WHERE id=$1`, [p.id, next, now]);
        await this.history(m, p.case_id, next === 'kept' ? 'promise_kept' : 'promise_broken', actor, { promiseId: p.id, dueDate: p.due });
        if (next === 'kept') result.promisesKept++;
        else result.promisesBroken++;
      }
      return result;
    });
  }

  // ---- reads (AC-S8A-03, 07, 08) -------------------------------------------------------------------------------------------

  async overview(): Promise<CollectionsOverviewDto> {
    const config = await this.config(this.dataSource.manager);
    const rows: { bucket: string; cases: string; total: string }[] = await this.dataSource.query(
      `SELECT bucket, count(*) AS cases, COALESCE(SUM(overdue_amount), 0) AS total FROM collection_cases WHERE tenant_id = $1 AND status = 'open' GROUP BY bucket`,
      [TENANT_ID],
    );
    const by = new Map(rows.map((r) => [r.bucket, r]));
    return {
      simulated: true,
      buckets: bucketLabels(config.bucketBounds).map((bucket) => ({
        bucket,
        cases: Number(by.get(bucket)?.cases ?? 0),
        overdueTotal: normalizeMoney(String(by.get(bucket)?.total ?? '0')),
      })),
    };
  }

  async queue(bucket?: string): Promise<CollectionQueueDto> {
    return { simulated: true, items: (await this.queuePage(bucket)).rows };
  }

  /** One window of the open cases, most days past due first with the account number as tiebreak; the total counts the bucket (AC-S14A-01, 02, 05). */
  async queuePage(bucket?: string, page: PageWindow = {}): Promise<Paged<CollectionCaseRowDto>> {
    const config = await this.config(this.dataSource.manager);
    if (bucket !== undefined && !bucketLabels(config.bucketBounds).includes(bucket)) {
      throw new ValidationFailedException([{ field: 'bucket', message: `must be one of: ${bucketLabels(config.bucketBounds).join(', ')}` }]);
    }
    const rows: CaseRow[] = await this.dataSource.query(
      `SELECT c.*, p.amount AS promise_amount, to_char(p.due_date, 'YYYY-MM-DD') AS promise_due
       FROM collection_cases c LEFT JOIN collection_promises p ON p.case_id = c.id AND p.status = 'open'
       WHERE c.tenant_id = $1 AND c.status = 'open' AND ($2::text IS NULL OR c.bucket = $2)
       ORDER BY c.days_past_due DESC, c.account_number, c.id
       LIMIT $3::bigint OFFSET $4::bigint`,
      [TENANT_ID, bucket ?? null, page.limit ?? null, page.offset ?? null],
    );
    const [{ n }]: { n: string }[] = await this.dataSource.query(
      `SELECT count(*) AS n FROM collection_cases c WHERE c.tenant_id = $1 AND c.status = 'open' AND ($2::text IS NULL OR c.bucket = $2)`,
      [TENANT_ID, bucket ?? null],
    );
    return { rows: rows.map(toRow), total: Number(n) };
  }

  async detail(id: string): Promise<CollectionCaseDetailDto> {
    const c = await this.findCase(this.dataSource.manager, id);
    const m = this.dataSource.manager;
    const contacts: ContactRow[] = await m.query(`SELECT * FROM collection_contacts WHERE case_id = $1 ORDER BY occurred_at, id`, [id]);
    const promises: PromiseRow[] = await m.query(
      `SELECT id, contact_id, amount, to_char(due_date, 'YYYY-MM-DD') AS due, status, resolved_at FROM collection_promises WHERE case_id = $1 ORDER BY created_at, id`,
      [id],
    );
    const history: HistoryRow[] = await m.query(`SELECT * FROM collection_case_history WHERE case_id = $1 ORDER BY created_at, id`, [id]);
    const config = await this.config(m);
    const pad = (h: number) => `${String(h).padStart(2, '0')}:00`;
    return {
      id: c.id,
      accountNumber: c.account_number,
      borrowerName: c.borrower_name,
      daysPastDue: c.days_past_due,
      bucket: c.bucket,
      overdueAmount: c.overdue_amount,
      outstandingBalance: c.outstanding_balance,
      simulated: true,
      status: c.status as 'open' | 'cured',
      contactWindow: { start: pad(config.contactRules.startHour), end: pad(config.contactRules.endHour), timeZone: await this.zone(m) },
      source: c.source,
      applicationId: c.application_id,
      missedInstallments: c.missed_installments ?? [],
      configVersion: c.config_version,
      lastFeedDate: dateOnly(c.last_feed_date),
      contacts: contacts.map(toContact),
      promises: promises.map(toPromise),
      history: history.map(toHistory),
    };
  }

  private async findCase(m: EntityManager, id: string, lock = false): Promise<CaseRow> {
    if (!UUID.test(id)) throw new NotFoundException('There is no collection case with that id.');
    const [c]: CaseRow[] = await m.query(`SELECT * FROM collection_cases WHERE id = $1 AND tenant_id = $2 ${lock ? 'FOR UPDATE' : ''}`, [id, TENANT_ID]);
    if (!c) throw new NotFoundException('There is no collection case with that id.');
    return c;
  }

  // ---- contact log, promise, rules (AC-S8A-09 to 17, 26) -------------------------------------------------------------------

  async logContact(id: string, body: LogContactBody | undefined, user: AuthUser): Promise<CollectionCaseDetailDto> {
    const input = parseContactInput(body);
    const actor = (await this.actorOf(user)) as Extract<Actor, { type: 'user' }>;
    const fullName = actor.name;
    await this.dataSource.transaction(async (m) => {
      // The case row lock serialises contacts on one case, so two simultaneous calls cannot both pass the frequency rule.
      const c = await this.findCase(m, id, true);
      if (c.status !== 'open') throw new HttpException({ message: 'This case is cured: the loan is no longer delinquent, so no contact or promise can be added.', code: 'CASE_CURED' }, 409);
      const config = await this.config(m);
      const zone = await this.zone(m);
      const now = this.clock.now();

      if (input.promise) {
        const [open] = await m.query(`SELECT 1 FROM collection_promises WHERE case_id = $1 AND status = 'open'`, [id]);
        if (open) throw new HttpException({ message: 'This case already has an open promise to pay.', code: 'PROMISE_ALREADY_OPEN' }, 409);
      }

      const earlier: { occurred_at: Date }[] = await m.query(
        `SELECT occurred_at FROM collection_contacts WHERE case_id = $1 AND occurred_at > $2`,
        [id, new Date(now.getTime() - (config.contactRules.windowDays + 1) * DAY_MS)],
      );
      const failure = checkContactRules(config, zone, now, earlier.map((e) => new Date(e.occurred_at)));
      if (failure) throw new HttpException({ message: failure.message, code: failure.code }, 422);

      if (input.promise) {
        const today = tenantDate(now, zone);
        const errors = [];
        if (compareMoney(input.promise.amount, c.outstanding_balance) === 1) {
          errors.push({ field: 'promiseAmount', message: `must not be above the outstanding balance of ${c.outstanding_balance}` });
        }
        if (input.promise.dueDate < today || input.promise.dueDate > addDays(today, config.promise.maxDaysAhead)) {
          errors.push({ field: 'promiseDate', message: `must be from ${today} to ${addDays(today, config.promise.maxDaysAhead)}` });
        }
        if (errors.length > 0) throw new ValidationFailedException(errors);
      }

      const [contact] = await m.query(
        `INSERT INTO collection_contacts (tenant_id, case_id, channel, outcome, note, collector_id, collector_name, occurred_at, config_version)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING id`,
        [TENANT_ID, id, input.channel, input.outcome, input.note, user.id, fullName, now, config.version],
      );
      // The history entry holds the contact id and the outcome code, not the note, so personal data is stored once.
      await this.history(m, id, 'contact', actor, { contactId: contact.id, channel: input.channel, outcome: input.outcome });
      if (input.promise) {
        const [promise] = await m.query(
          `INSERT INTO collection_promises (tenant_id, case_id, contact_id, amount, due_date) VALUES ($1,$2,$3,$4,$5) RETURNING id`,
          [TENANT_ID, id, contact.id, input.promise.amount, input.promise.dueDate],
        );
        await this.history(m, id, 'promise_recorded', actor, { promiseId: promise.id, amount: input.promise.amount, dueDate: input.promise.dueDate });
      }
    });
    return this.detail(id);
  }
}

// ---- row mapping -------------------------------------------------------------------------------------------------------------

interface CaseRow {
  id: string;
  account_number: string;
  borrower_name: string;
  days_past_due: number;
  bucket: string;
  overdue_amount: string;
  outstanding_balance: string;
  status: string;
  source: string;
  config_version: string;
  last_feed_date: Date | string;
  application_id: string | null;
  missed_installments: MissedInstallmentDto[] | null;
  promise_amount?: string | null;
  promise_due?: string | null;
}
interface ContactRow { id: string; channel: string; outcome: string; note: string | null; collector_name: string; occurred_at: Date; config_version: string }
interface PromiseRow { id: string; contact_id: string; amount: string; due: string; status: string; resolved_at: Date | null }
interface HistoryRow { id: string; kind: string; actor_type: string; actor_name: string; detail: unknown; created_at: Date }

const toRow = (c: CaseRow): CollectionCaseRowDto => ({
  id: c.id,
  accountNumber: c.account_number,
  borrowerName: c.borrower_name,
  daysPastDue: c.days_past_due,
  bucket: c.bucket,
  overdueAmount: c.overdue_amount,
  outstandingBalance: c.outstanding_balance,
  openPromise: c.promise_amount ? { amount: c.promise_amount, dueDate: c.promise_due as string } : null,
  source: c.source,
  applicationId: c.application_id,
  missedInstallments: c.missed_installments ?? [],
  simulated: true,
});
const toContact = (c: ContactRow): ContactDto => ({
  id: c.id,
  channel: c.channel as ContactDto['channel'],
  outcome: c.outcome as ContactDto['outcome'],
  note: c.note,
  collectorName: c.collector_name,
  occurredAt: iso(c.occurred_at),
  configVersion: c.config_version,
});
const toPromise = (p: PromiseRow): PromiseDto => ({
  id: p.id,
  contactId: p.contact_id,
  amount: p.amount,
  dueDate: p.due,
  status: p.status as PromiseDto['status'],
  resolvedAt: p.resolved_at ? iso(p.resolved_at) : null,
});
const toHistory = (h: HistoryRow): CaseHistoryDto => ({
  id: h.id,
  kind: h.kind,
  actorType: h.actor_type as 'user' | 'system',
  actorName: h.actor_name,
  detail: h.detail,
  occurredAt: iso(h.created_at),
  simulated: true,
});
