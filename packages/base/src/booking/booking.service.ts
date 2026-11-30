import { ComplianceService } from '../compliance';
import { ConsentsService } from '../consents/consents.service';
import { ConflictException, ForbiddenException, Inject, Injectable, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { CORE_PORT, DISBURSEMENT_PORT, PortUnavailableError, parseLoanAccountResult } from '@whitebank/contracts';
import type { CorePort, DisbursementPort, LoanAccountResult, PortFailureCause } from '@whitebank/contracts';
import { ACCEPTED_OR_LATER, ValidationFailedException, can } from '@whitebank/core';
import type { ApplicationDto, ApplicationStatus, AuthUser, BookingFailedRowDto, LoanDto, Paged, PageWindow } from '@whitebank/core';
import { DataSource, EntityManager } from 'typeorm';
import { ApplicationsService } from '../applications';
import { ExpiryService } from '../closure/expiry.service';
import { ApplicationEntity, BookingRequestEntity, ProductEntity, RecommendationEntity, UserEntity } from '../entities';
import { HISTORY_SERVICE } from '../history';
import type { IHistoryService } from '../history';
import { IntegrationService } from '../integration';
import type { AttemptFailure } from '../integration';

const MAX_KEY = 200;
const FAILED_MESSAGE = 'The core did not confirm the booking. The application is Booking failed and is in the exception queue.';
const RETRY_ONLY = 'The booking failed and is retried by loan ops; it cannot be approved again.';
const REASONS: Record<PortFailureCause, string> = {
  timeout: 'The core did not answer in time',
  outage: 'The core could not be reached',
  malformed: 'The core sent a reply that could not be read',
};
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Offer acceptance, booking preparation and approval (ADR-004). Every write runs in one transaction. */
@Injectable()
export class BookingService {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    @Inject(CORE_PORT) private readonly core: CorePort,
    @Inject(DISBURSEMENT_PORT) private readonly disbursement: DisbursementPort,
    @Inject(HISTORY_SERVICE) private readonly history: IHistoryService,
    private readonly applications: ApplicationsService,
    private readonly compliance: ComplianceService,
    private readonly expiry: ExpiryService,
    private readonly consents: ConsentsService,
    private readonly integration: IntegrationService,
  ) {}

  /** Locks the application row for the rest of the transaction (SELECT ... FOR UPDATE). */
  private async lock(m: EntityManager, id: string): Promise<ApplicationEntity> {
    const app = UUID.test(id)
      ? await m.getRepository(ApplicationEntity).createQueryBuilder('a').setLock('pessimistic_write').where('a.id = :id', { id }).getOne()
      : null;
    if (!app) throw new NotFoundException('That application does not exist.');
    return app;
  }

  private async actorName(m: EntityManager, user: AuthUser): Promise<string> {
    return (await m.findOneBy(UserEntity, { id: user.id }))?.fullName ?? user.username;
  }

  private mustBe(app: ApplicationEntity, status: ApplicationStatus, what: string): void {
    if (app.status !== status) {
      throw new ConflictException(`Cannot ${what}: the application is not in a state that allows it.`);
    }
  }

  async acceptOffer(id: string, user: AuthUser): Promise<ApplicationDto> {
    // Before the transaction, so an expiry is committed and not rolled back by the 409 below (AC-S2B-15).
    await this.expiry.expireDue();
    await this.dataSource.transaction(async (m) => {
      const app = await this.lock(m, id);
      await this.compliance.assertWritable(m, id);
      // The sweep ran before this transaction; an offer that lapsed while this request waited for the row lock is caught here.
      if (app.status === 'Expired' || (app.offerExpiresAt && app.offerExpiresAt <= this.expiry.now())) throw new ConflictException('Cannot accept the offer: the offer has expired.');
      await this.consents.assertNotRevoked(m, app);
      if (app.status !== 'Auto-approved' && app.status !== 'Approved') {
        throw new ConflictException('Cannot accept the offer: the application is not in a state that allows it.');
      }
      const from = app.status;
      await m.update(ApplicationEntity, { id }, { status: 'Offer accepted', offerAcceptedAt: new Date(), offerAcceptedBy: user.id, updatedAt: new Date() });
      await this.history.append(m, {
        tenantId: app.tenantId,
        applicationId: id,
        actor: { type: 'user', id: user.id, name: await this.actorName(m, user) },
        action: 'accept_offer',
        fromStatus: from,
        toStatus: 'Offer accepted',
        note: { signature: 'simulated e-signature' },
        simulated: true,
      });
    });
    return this.applications.get(user, id);
  }

  async prepare(id: string, user: AuthUser): Promise<ApplicationDto> {
    await this.expiry.expireDue();
    // The controller limits the route to loan ops; the rule is repeated here so another caller cannot bypass it (ADR-003 R2, A-S15A-1).
    if (!can(user.role, 'prepare_booking')) throw new ForbiddenException('Only loan operations can prepare a booking.');
    await this.dataSource.transaction(async (m) => {
      const app = await this.lock(m, id);
      await this.compliance.assertWritable(m, id);
      await this.consents.assertNotRevoked(m, app);
      this.mustBe(app, 'Offer accepted', 'prepare the booking');
      await m.insert(BookingRequestEntity, { tenantId: app.tenantId, applicationId: id, status: 'pending', preparedBy: user.id });
      await m.update(ApplicationEntity, { id }, { status: 'Pending booking approval', updatedAt: new Date() });
      await this.history.append(m, {
        tenantId: app.tenantId,
        applicationId: id,
        actor: { type: 'user', id: user.id, name: await this.actorName(m, user) },
        action: 'prepare_booking',
        fromStatus: 'Offer accepted',
        toStatus: 'Pending booking approval',
      });
    });
    return this.applications.get(user, id);
  }

  async approve(id: string, user: AuthUser, key: string | undefined): Promise<LoanDto> {
    await this.expiry.expireDue();
    if (!key || !key.trim() || key.length > MAX_KEY) {
      throw new ValidationFailedException([{ field: 'Idempotency-Key', message: `The Idempotency-Key header is required (1 to ${MAX_KEY} characters).` }]);
    }
    const done = await this.dataSource.transaction(async (m) => {
      const app = await this.lock(m, id);
      await this.compliance.assertWritable(m, id);
      await this.consents.assertNotRevoked(m, app);
      const req = await m.findOneBy(BookingRequestEntity, { applicationId: id });

      if (req?.status === 'approved' && req.idempotencyKey === key) return this.loanDto(m, id); // replay
      if (app.status === 'Booked') throw new ConflictException('This application is already booked with a different idempotency key.');
      if (app.status === 'Booking failed') throw new ConflictException(RETRY_ONLY);
      const used = await m
        .getRepository(BookingRequestEntity)
        .createQueryBuilder('b')
        .where('b.tenantId = :t AND b.idempotencyKey = :k AND b.applicationId <> :id', { t: app.tenantId, k: key, id })
        .getCount();
      if (used > 0) throw new ConflictException('This idempotency key was already used for another application.');

      this.mustBe(app, 'Pending booking approval', 'approve the booking');
      if (!req) throw new ConflictException('There is no prepared booking for this application.');
      if (req.preparedBy === user.id) {
        throw new ForbiddenException('Maker and checker must be different people: the user who prepared the booking cannot approve it.');
      }
      return this.bookOnCore(m, app, req, key, user, false);
    });
    if (done === null) throw new ServiceUnavailableException(FAILED_MESSAGE); // after the failure record committed
    return done;
  }

  /** Loan ops retries a Booking failed application with the stored key; the checker approval already exists (A22). */
  async retry(id: string, user: AuthUser, key: string | undefined): Promise<LoanDto> {
    await this.expiry.expireDue();
    // The controller already limits the route to loan ops; the rule is repeated here so another caller cannot bypass it (ADR-003 R2).
    if (!can(user.role, 'retry_booking')) throw new ForbiddenException('Only loan operations can retry a booking.');
    const done = await this.dataSource.transaction(async (m) => {
      const app = await this.lock(m, id);
      await this.compliance.assertWritable(m, id);
      await this.consents.assertNotRevoked(m, app);
      if (app.status !== 'Booking failed') throw new ConflictException('Only a Booking failed application can be retried.');
      const req = await m.findOneByOrFail(BookingRequestEntity, { applicationId: id });
      if (key !== undefined && key !== req.idempotencyKey) {
        throw new ConflictException('The Idempotency-Key does not match the key of this booking.');
      }
      return this.bookOnCore(m, app, req, req.idempotencyKey!, user, true);
    });
    if (done === null) throw new ServiceUnavailableException(FAILED_MESSAGE);
    return done;
  }

  /**
   * The bounded core call and what follows, inside the caller's transaction. Returns the loan, or null when the core
   * did not confirm: the failure is then recorded (and commits) and the caller answers 503 afterwards (D6).
   * shortcut: the core call holds the transaction and the row lock for up to the bounded attempts; fine for the simulator.
   */
  private async bookOnCore(
    m: EntityManager,
    app: ApplicationEntity,
    req: BookingRequestEntity,
    key: string,
    user: AuthUser,
    retrying: boolean,
  ): Promise<LoanDto | null> {
    const id = app.id;
    const actor = { type: 'user' as const, id: user.id, name: await this.actorName(m, user) };
    const product = await m.findOneByOrFail(ProductEntity, { id: app.productId });
    const failures: AttemptFailure[] = [];
    // Attempt numbers are cumulative per booking request (A43).
    const recordFailures = async () => {
      for (const f of failures) {
        await this.history.append(m, {
          tenantId: app.tenantId,
          applicationId: id,
          actor,
          action: 'Booking attempt failed',
          fromStatus: null,
          toStatus: null,
          note: { attempt: req.attempts + f.attempt, cause: f.cause, outcome: 'failed', idempotencyKey: key },
          simulated: true,
        });
      }
    };
    const approval = retrying ? {} : { approvedBy: user.id, approvedAt: new Date(), idempotencyKey: key }; // a retry never touches the approver

    let account: LoanAccountResult;
    try {
      account = await this.integration.call(
        'core',
        () =>
          this.core.createLoanAccount(
            { idempotencyKey: key, applicationId: id, principal: app.offeredAmount!, tenorMonths: app.offeredTenorMonths!, annualRate: product.annualRate },
            m,
          ),
        parseLoanAccountResult,
        (f) => failures.push(f),
      );
    } catch (e) {
      if (!(e instanceof PortUnavailableError)) throw e;
      await recordFailures();
      await m.update(
        BookingRequestEntity,
        { id: req.id },
        { status: 'failed', attempts: req.attempts + failures.length, lastFailureReason: REASONS[e.cause], lastAttemptAt: new Date(), ...approval },
      );
      if (!retrying) {
        await m.update(ApplicationEntity, { id }, { status: 'Booking failed', updatedAt: new Date() });
        await this.history.append(m, {
          tenantId: app.tenantId,
          applicationId: id,
          actor,
          action: 'Booking failed',
          fromStatus: 'Pending booking approval',
          toStatus: 'Booking failed',
          simulated: true,
        });
      }
      return null;
    }

    await recordFailures();
    await this.disbursement.disburse({ idempotencyKey: key, applicationId: id, accountNumber: account.accountNumber, amount: app.offeredAmount! }, m);
    const attempt = req.attempts + failures.length + 1;
    await m.update(
      BookingRequestEntity,
      { id: req.id },
      { status: 'approved', attempts: attempt, lastAttemptAt: new Date(), loanAccountNumber: account.accountNumber, ...approval },
    );
    await m.update(ApplicationEntity, { id }, { status: 'Booked', updatedAt: new Date() });
    if (retrying) {
      await this.history.append(m, {
        tenantId: app.tenantId,
        applicationId: id,
        actor,
        action: 'Booking retried',
        fromStatus: null,
        toStatus: null,
        note: { attempt, outcome: 'booked', idempotencyKey: key },
        simulated: true,
      });
    }
    await this.history.append(m, {
      tenantId: app.tenantId,
      applicationId: id,
      actor,
      action: 'approve_booking',
      fromStatus: retrying ? 'Booking failed' : 'Pending booking approval',
      toStatus: 'Booked',
      note: { accountNumber: account.accountNumber },
      simulated: true,
    });
    return this.loanDto(m, id);
  }

  /** One window of the Booking failed queue, oldest last attempt first; the total counts the whole queue (AC-S14A-01, 02, 04). */
  // shortcut: no tenant_id predicate, one tenant in the MVP (A14); add it with multi-tenancy (S11).
  async bookingFailedQueuePage(page: PageWindow = {}): Promise<Paged<BookingFailedRowDto>> {
    await this.expiry.expireDue();
    const [{ n }]: { n: string }[] = await this.dataSource.query(
      `SELECT count(*) AS n FROM applications a JOIN booking_requests b ON b.application_id = a.id JOIN applicants p ON p.id = a.applicant_id WHERE a.status = 'Booking failed'`,
    );
    const rows: { id: string; name: string; offered_amount: string; offered_tenor_months: number; last_attempt_at: Date; attempts: number; last_failure_reason: string | null; idempotency_key: string | null }[] = await this.dataSource.query(
      `SELECT a.id, p.name, a.offered_amount, a.offered_tenor_months, b.last_attempt_at, b.attempts, b.last_failure_reason, b.idempotency_key
       FROM applications a
       JOIN booking_requests b ON b.application_id = a.id
       JOIN applicants p ON p.id = a.applicant_id
       WHERE a.status = 'Booking failed'
       ORDER BY b.last_attempt_at ASC, a.id
       LIMIT $1::bigint OFFSET $2::bigint`,
      [page.limit ?? null, page.offset ?? null],
    );
    return {
      total: Number(n),
      rows: rows.map((r) => ({
        applicationId: r.id,
        applicantName: r.name,
        amount: r.offered_amount,
        tenorMonths: r.offered_tenor_months,
        lastFailedAt: new Date(r.last_attempt_at).toISOString(),
        attempts: r.attempts,
        lastFailureReason: r.last_failure_reason ?? '',
        idempotencyKeyRef: r.idempotency_key ?? '',
      })),
    };
  }

  /** Visible to the roles that may see the case; 404 until the loan exists. */
  async getLoan(id: string, user: AuthUser): Promise<LoanDto> {
    const m = this.dataSource.manager;
    const app = UUID.test(id) ? await m.findOneBy(ApplicationEntity, { id }) : null;
    if (!app) throw new NotFoundException('That application does not exist.');
    const sees =
      can(user.role, 'view_all_applications') ||
      (user.role === 'approver' && (await m.existsBy(RecommendationEntity, { applicationId: id }))) ||
      (can(user.role, 'view_accepted_applications') && ACCEPTED_OR_LATER.includes(app.status as ApplicationStatus));
    if (!sees) throw new ForbiddenException('You do not have access to this application.');
    return this.loanDto(m, id);
  }

  private async loanDto(m: EntityManager, applicationId: string): Promise<LoanDto> {
    const [a] = await m.query(
      `SELECT id, account_number, principal, tenor_months, annual_rate, total_interest, total_paid FROM sim_loan_accounts WHERE application_id = $1`,
      [applicationId],
    );
    if (!a) throw new NotFoundException('This application has no loan account yet.');
    const rows = await m.query(
      `SELECT number, instalment, interest, principal, balance FROM sim_schedule_rows WHERE account_id = $1 ORDER BY number`,
      [a.id],
    );
    const [d] = await m.query(`SELECT id, amount, status FROM sim_disbursements WHERE application_id = $1`, [applicationId]);
    return {
      accountNumber: a.account_number,
      principal: a.principal,
      tenorMonths: a.tenor_months,
      annualRate: a.annual_rate,
      totalInterest: a.total_interest,
      totalPaid: a.total_paid,
      schedule: rows,
      disbursement: { id: d.id, amount: d.amount, status: d.status, simulated: true },
      simulated: true,
    };
  }
}
