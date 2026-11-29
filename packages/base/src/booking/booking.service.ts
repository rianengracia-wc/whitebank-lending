import { ConflictException, ForbiddenException, Inject, Injectable, NotFoundException, NotImplementedException } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { CORE_PORT, DISBURSEMENT_PORT } from '@whitebank/contracts';
import type { CorePort, DisbursementPort } from '@whitebank/contracts';
import { ACCEPTED_OR_LATER, ValidationFailedException, can } from '@whitebank/core';
import type { ApplicationDto, ApplicationStatus, AuthUser, BookingFailedRowDto, LoanDto } from '@whitebank/core';
import { DataSource, EntityManager } from 'typeorm';
import { ApplicationsService } from '../applications';
import { ApplicationEntity, BookingRequestEntity, ProductEntity, RecommendationEntity, UserEntity } from '../entities';
import { HISTORY_SERVICE } from '../history';
import type { IHistoryService } from '../history';

const MAX_KEY = 200;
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
    await this.dataSource.transaction(async (m) => {
      const app = await this.lock(m, id);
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
    await this.dataSource.transaction(async (m) => {
      const app = await this.lock(m, id);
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
    if (!key || !key.trim() || key.length > MAX_KEY) {
      throw new ValidationFailedException([{ field: 'Idempotency-Key', message: `The Idempotency-Key header is required (1 to ${MAX_KEY} characters).` }]);
    }
    return this.dataSource.transaction(async (m) => {
      const app = await this.lock(m, id);
      const req = await m.findOneBy(BookingRequestEntity, { applicationId: id });

      if (req?.status === 'approved' && req.idempotencyKey === key) return this.loanDto(m, id); // replay
      if (app.status === 'Booked') throw new ConflictException('This application is already booked with a different idempotency key.');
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

      const product = await m.findOneByOrFail(ProductEntity, { id: app.productId });
      const account = await this.core.createLoanAccount(
        { idempotencyKey: key, applicationId: id, principal: app.offeredAmount!, tenorMonths: app.offeredTenorMonths!, annualRate: product.annualRate },
        m,
      );
      await this.disbursement.disburse({ idempotencyKey: key, applicationId: id, accountNumber: account.accountNumber, amount: app.offeredAmount! }, m);

      await m.update(
        BookingRequestEntity,
        { id: req.id },
        { status: 'approved', approvedBy: user.id, approvedAt: new Date(), idempotencyKey: key, loanAccountNumber: account.accountNumber },
      );
      await m.update(ApplicationEntity, { id }, { status: 'Booked', updatedAt: new Date() });
      await this.history.append(m, {
        tenantId: app.tenantId,
        applicationId: id,
        actor: { type: 'user', id: user.id, name: await this.actorName(m, user) },
        action: 'approve_booking',
        fromStatus: 'Pending booking approval',
        toStatus: 'Booked',
        note: { accountNumber: account.accountNumber },
        simulated: true,
      });
      return this.loanDto(m, id);
    });
  }

  /** Frozen signature (task 5.2): loan ops retries a Booking failed application with the stored key. */
  retry(_id: string, _user: AuthUser, _key: string | undefined): Promise<LoanDto> {
    throw new NotImplementedException('Task 5.2');
  }

  /** Frozen signature (task 5.3): Booking failed applications, oldest failure first. */
  bookingFailedQueue(): Promise<BookingFailedRowDto[]> {
    throw new NotImplementedException('Task 5.3');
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
