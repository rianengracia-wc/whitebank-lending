import { randomInt } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import type {
  BureauPort,
  BureauResult,
  CorePort,
  CreateLoanAccountRequest,
  DelinquencyFeedPort,
  DelinquencyFeedResult,
  DelinquentLoan,
  CustomerRecord,
  DisburseRequest,
  DisbursementPort,
  DisbursementResult,
  KycAmlPort,
  KycAmlResult,
  LoanAccountResult,
  ScheduleRow,
} from '@whitebank/contracts';
import { TENANT_ID } from '../seed-data';
import type { SimulatorName } from '@whitebank/core';
import { personaFor } from './personas';
import { bookedLoanFigures } from './booked-loans';
import { buildSchedule } from './schedule';
import { SimulatorSwitches } from './switches';

/** Applies this call's switch mode: outage throws, timeout never answers; returns the mode the adapter itself must act on. */
export async function misbehave(switches: SimulatorSwitches, name: SimulatorName): Promise<'malformed' | 'failure_after_commit' | undefined> {
  const mode = switches.take(name);
  if (mode === 'outage') throw new Error(`The simulated ${name} is down (outage switch).`);
  if (mode === 'timeout') {
    // Never answers; the unref'd timer lets Jest and the process exit.
    await new Promise<never>(() => setTimeout(() => undefined, 2 ** 30).unref());
  }
  return mode === 'malformed' || mode === 'failure_after_commit' ? mode : undefined;
}

const AFTER_COMMIT_MESSAGE = 'The simulated core failed after it committed the account (failure after commit switch).';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Unknown customers: no bureau file, nothing owed, clean screening. */
const NO_FILE = {
  file: 'none',
  monthlyObligations: '0.00',
  existingDefault: false,
  delinquencies12m: 0,
  creditHistoryYears: 0,
} as const;

@Injectable()
export class SimulatedBureau implements BureauPort {
  constructor(@Inject(SimulatorSwitches) private readonly switches: SimulatorSwitches) {}

  async pull(customerId: string): Promise<BureauResult> {
    if ((await misbehave(this.switches, 'bureau')) === 'malformed') return 'not a bureau file' as unknown as BureauResult;
    const bureau = personaFor(customerId)?.bureau ?? NO_FILE;
    return { ...bureau, simulated: true, raw: { source: 'simulated-bureau', customerId, ...bureau } };
  }
}

@Injectable()
export class SimulatedKycAml implements KycAmlPort {
  constructor(@Inject(SimulatorSwitches) private readonly switches: SimulatorSwitches) {}

  async screen(customerId: string): Promise<KycAmlResult> {
    if ((await misbehave(this.switches, 'kyc_aml')) === 'malformed') return 'not a screening result' as unknown as KycAmlResult;
    const kyc = personaFor(customerId)?.kyc ?? { kyc: 'pass', sanctionsHit: false, fraud: 'low' as const };
    return { ...kyc, simulated: true, raw: { source: 'simulated-kyc-aml', customerId, ...kyc } };
  }
}

@Injectable()
export class SimulatedCore implements CorePort {
  constructor(
    @Inject(DataSource) private readonly dataSource: DataSource,
    @Inject(SimulatorSwitches) private readonly switches: SimulatorSwitches,
  ) {}

  async getCustomer(customerId: string): Promise<CustomerRecord | null> {
    if (!UUID.test(customerId)) return null;
    const rows: { name: string; dob: string; income: string; years: number }[] = await this.dataSource.query(
      `SELECT name, to_char(date_of_birth, 'YYYY-MM-DD') AS dob, monthly_income AS income, employment_years AS years
       FROM sim_customers WHERE id = $1 AND tenant_id = $2`,
      [customerId, TENANT_ID],
    );
    if (rows.length === 0) return null;
    const r = rows[0];
    return { customerId, name: r.name, dateOfBirth: r.dob, monthlyIncome: r.income, employmentYears: r.years, simulated: true };
  }

  async createLoanAccount(request: CreateLoanAccountRequest, context?: unknown): Promise<LoanAccountResult> {
    const fault = await misbehave(this.switches, 'core');
    if (fault === 'malformed') return { simulated: true, created: true } as unknown as LoanAccountResult;
    // After commit: write on the core's own connection so it commits at once, whatever the caller's transaction does.
    // The sim_* rows must have no foreign key to the caller's rows, or this write would wait on an uncommitted parent.
    const db = fault === 'failure_after_commit' ? this.dataSource : context instanceof EntityManager ? context : this.dataSource;
    const built = buildSchedule(request.principal, request.annualRate, request.tenorMonths);
    // Idempotent on (tenant, key): a concurrent twin waits on the unique index, then sees DO NOTHING.
    const inserted: { id: string }[] = await db.query(
      `INSERT INTO sim_loan_accounts (tenant_id, idempotency_key, application_id, account_number, principal, tenor_months, annual_rate, total_interest, total_paid)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) ON CONFLICT (tenant_id, idempotency_key) DO NOTHING RETURNING id`,
      [
        TENANT_ID,
        request.idempotencyKey,
        request.applicationId,
        `SIM-${randomInt(10 ** 9, 10 ** 10)}`,
        request.principal,
        request.tenorMonths,
        request.annualRate,
        built.totalInterest,
        built.totalPaid,
      ],
    );
    if (inserted.length === 0) {
      if (fault) throw new Error(AFTER_COMMIT_MESSAGE);
      return this.existingAccount(db, request.idempotencyKey, false, request.applicationId);
    }

    const id = inserted[0].id;
    for (const r of built.rows) {
      await db.query(
        `INSERT INTO sim_schedule_rows (account_id, number, instalment, interest, principal, balance) VALUES ($1,$2,$3,$4,$5,$6)`,
        [id, r.number, r.instalment, r.interest, r.principal, r.balance],
      );
    }
    if (fault) throw new Error(AFTER_COMMIT_MESSAGE);
    return this.existingAccount(db, request.idempotencyKey, true);
  }

  private async existingAccount(db: DataSource | EntityManager, key: string, created = false, applicationId?: string): Promise<LoanAccountResult> {
    const [a] = await db.query(
      `SELECT id, application_id, account_number, principal, tenor_months, annual_rate, total_interest, total_paid
       FROM sim_loan_accounts WHERE tenant_id = $1 AND idempotency_key = $2`,
      [TENANT_ID, key],
    );
    if (applicationId && a.application_id !== applicationId) throw new Error('This idempotency key was already used for another application.');
    const schedule: ScheduleRow[] = (
      await db.query(
        `SELECT number, instalment, interest, principal, balance FROM sim_schedule_rows WHERE account_id = $1 ORDER BY number`,
        [a.id],
      )
    ).map((r: ScheduleRow) => ({
      number: r.number,
      instalment: r.instalment,
      interest: r.interest,
      principal: r.principal,
      balance: r.balance,
    }));
    return {
      simulated: true,
      accountNumber: a.account_number,
      principal: a.principal,
      tenorMonths: a.tenor_months,
      annualRate: a.annual_rate,
      schedule,
      totalInterest: a.total_interest,
      totalPaid: a.total_paid,
      created,
    };
  }
}

@Injectable()
export class SimulatedDisbursement implements DisbursementPort {
  constructor(@Inject(DataSource) private readonly dataSource: DataSource) {}

  async disburse(request: DisburseRequest, context?: unknown): Promise<DisbursementResult> {
    const db = context instanceof EntityManager ? context : this.dataSource;
    const inserted: { id: string }[] = await db.query(
      `INSERT INTO sim_disbursements (tenant_id, idempotency_key, application_id, account_number, amount, status)
       VALUES ($1,$2,$3,$4,$5,'released') ON CONFLICT (tenant_id, idempotency_key) DO NOTHING RETURNING id`,
      [TENANT_ID, request.idempotencyKey, request.applicationId, request.accountNumber, request.amount],
    );
    const [d] = await db.query(
      `SELECT id, application_id, account_number, amount FROM sim_disbursements WHERE tenant_id = $1 AND idempotency_key = $2`,
      [TENANT_ID, request.idempotencyKey],
    );
    if (d.application_id !== request.applicationId) throw new Error('This idempotency key was already used for another application.');
    return {
      simulated: true,
      disbursementId: d.id,
      accountNumber: d.account_number,
      amount: d.amount,
      status: 'released',
      created: inserted.length > 0,
    };
  }
}

/** The simulated daily delinquency feed (S8a seeded rows; S8b adds booked loans with a missed installment, figures from the core's schedule). */
@Injectable()
export class SimulatedDelinquencyFeed implements DelinquencyFeedPort {
  constructor(
    @Inject(DataSource) private readonly dataSource: DataSource,
    @Inject(SimulatorSwitches) private readonly switches: SimulatorSwitches,
  ) {}

  async getFeed(asOf: string): Promise<DelinquencyFeedResult> {
    if ((await misbehave(this.switches, 'delinquency_feed')) === 'malformed') return 'not a feed' as unknown as DelinquencyFeedResult;
    const rows: { account_number: string; borrower_name: string; days_past_due: number; overdue_amount: string; outstanding_balance: string; source: string }[] =
      await this.dataSource.query(
        `SELECT account_number, borrower_name, days_past_due, overdue_amount, outstanding_balance, source
         FROM sim_delinquent_loans WHERE tenant_id = $1 ORDER BY account_number`,
        [TENANT_ID],
      );
    return {
      simulated: true,
      asOf,
      loans: [
        ...rows.map((r) => ({
        simulated: true as const,
        accountNumber: r.account_number,
        borrowerName: r.borrower_name,
        daysPastDue: r.days_past_due,
        overdueAmount: r.overdue_amount,
        outstandingBalance: r.outstanding_balance,
        source: r.source,
      })),
        ...(await this.bookedLoans(asOf)),
      ],
    };
  }

  /** Booked loans with at least one missed installment (source `booked`); the borrower is the application's applicant. */
  private async bookedLoans(asOf: string): Promise<DelinquentLoan[]> {
    const missed: { account_number: string; application_id: string; borrower_name: string; id: string; number: number; due: string; amount: string }[] =
      await this.dataSource.query(
        `SELECT a.account_number, a.application_id, p.name AS borrower_name, a.id, m.installment AS number,
                to_char(m.due_date, 'YYYY-MM-DD') AS due, m.amount
         FROM sim_missed_installments m
         JOIN sim_loan_accounts a ON a.account_number = m.account_number AND a.tenant_id = $1
         JOIN applications ap ON ap.id = a.application_id
         JOIN applicants p ON p.id = ap.applicant_id
         ORDER BY a.account_number, m.installment`,
        [TENANT_ID],
      );
    const loans: DelinquentLoan[] = [];
    for (const account of new Set(missed.map((m) => m.account_number))) {
      const mine = missed.filter((m) => m.account_number === account);
      const schedule: ScheduleRow[] = await this.dataSource.query(
        `SELECT number, instalment, interest, principal, balance FROM sim_schedule_rows WHERE account_id = $1 ORDER BY number`,
        [mine[0].id],
      );
      const missedInstallments = mine.map((m) => ({ number: m.number, dueDate: m.due, amount: m.amount }));
      loans.push({
        simulated: true,
        accountNumber: account,
        borrowerName: mine[0].borrower_name,
        ...bookedLoanFigures(schedule, missedInstallments, asOf),
        source: 'booked',
        applicationId: mine[0].application_id,
        missedInstallments,
      });
    }
    return loans;
  }
}
