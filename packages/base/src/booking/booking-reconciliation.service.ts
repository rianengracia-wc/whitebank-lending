import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { RECONCILIATION_BASIS } from '@whitebank/core';
import type { BookingFailedOutcomeDto, BookingReconciliationDto, ReconciliationCaseDto, ReconciliationCheck, ReconciliationFindingDto, RetryOutcome } from '@whitebank/core';
import Decimal from 'decimal.js';
import { DataSource } from 'typeorm';

/** Everything the checks need about one booking case, read in bulk and joined in memory. Money is a decimal string. */
export interface ReconciliationCaseInput {
  applicationId: string;
  status: string;
  amount: string;
  tenorMonths: number;
  offeredAmount: string | null;
  offeredTenorMonths: number | null;
  request: { status: string; loanAccountNumber: string | null } | null;
  account: { accountNumber: string; principal: string; tenorMonths: number; totalPaid: string } | null;
  schedule: { rows: number; instalmentTotal: string; principalTotal: string; lastBalance: string } | null;
  disbursement: { amount: string; accountNumber: string } | null;
  decision: { outcome: string; amount: string | null; tenorMonths: number | null } | null;
  hasApprovedApproval: boolean;
}

const money = (v: string): string => new Decimal(v).toFixed(2);
const same = (a: string, b: string): boolean => new Decimal(a).eq(new Decimal(b));
const REQUEST_STATUS_FOR: Record<string, string> = { Booked: 'approved', 'Booking failed': 'failed', 'Pending booking approval': 'pending' };

/** The checks of one booking case (A-S6C-2). Pure: no clock, no database. A case with no finding is consistent. */
export function checkCase(c: ReconciliationCaseInput): ReconciliationFindingDto[] {
  const out: ReconciliationFindingDto[] = [];
  const add = (code: ReconciliationCheck, message: string, expected: string, found: string) => out.push({ code, message, expected, found });
  const booked = c.status === 'Booked';
  const { account, schedule, disbursement, request, decision } = c;

  if (booked && !account) add('BOOKED_NO_ACCOUNT', 'The application is Booked but there is no loan account for it.', 'a loan account', 'none');

  if ((account || schedule || disbursement) && !booked) {
    const held = [account && 'a loan account', schedule && 'a repayment schedule', disbursement && 'a disbursement'].filter(Boolean).join(', ').replace(/, ([^,]*)$/, ' and $1');
    add('ACCOUNT_BEFORE_BOOKED', `The simulated core holds ${held} but the application is not Booked.`, 'status Booked', `status ${c.status}`);
  }

  if (account) {
    if (c.offeredAmount === null || c.offeredTenorMonths === null) {
      add('TERMS_MISMATCH', 'A loan account exists but the application has no offered terms to compare it with.', 'offered terms', `${money(account.principal)} over ${account.tenorMonths} months`);
    } else {
      if (!same(account.principal, c.offeredAmount)) add('TERMS_MISMATCH', 'The loan amount differs from the offered amount.', money(c.offeredAmount), money(account.principal));
      if (account.tenorMonths !== c.offeredTenorMonths) add('TERMS_MISMATCH', 'The loan tenor differs from the offered tenor.', `${c.offeredTenorMonths} months`, `${account.tenorMonths} months`);
    }

    if (!schedule || schedule.rows === 0) {
      add('SCHEDULE_MISMATCH', 'The loan has no repayment schedule.', `${account.tenorMonths} schedule rows`, 'no schedule');
    } else {
      if (schedule.rows !== account.tenorMonths) add('SCHEDULE_MISMATCH', 'The schedule has a different number of rows than the tenor.', `${account.tenorMonths} rows`, `${schedule.rows} rows`);
      if (!same(schedule.instalmentTotal, account.totalPaid)) add('SCHEDULE_MISMATCH', 'The instalments do not add up to the total to be paid.', money(account.totalPaid), money(schedule.instalmentTotal));
      if (!same(schedule.principalTotal, account.principal)) add('SCHEDULE_MISMATCH', 'The principal in the schedule does not add up to the loan amount.', money(account.principal), money(schedule.principalTotal));
      if (!same(schedule.lastBalance, '0')) add('SCHEDULE_MISMATCH', 'The balance after the last instalment is not zero.', '0.00', money(schedule.lastBalance));
    }

    if (disbursement) {
      if (!same(disbursement.amount, account.principal)) add('DISBURSEMENT_MISMATCH', 'The disbursed amount differs from the loan amount.', money(account.principal), money(disbursement.amount));
      if (disbursement.accountNumber !== account.accountNumber) add('DISBURSEMENT_MISMATCH', 'The disbursement is for a different loan account.', account.accountNumber, disbursement.accountNumber);
    }
  }
  if (booked && !disbursement) add('DISBURSEMENT_MISMATCH', 'The application is Booked but nothing was disbursed.', 'a disbursement', 'none');

  const wanted = REQUEST_STATUS_FOR[c.status];
  if (wanted && (!request || request.status !== wanted)) {
    add('BOOKING_REQUEST_MISMATCH', `A ${c.status} application needs a ${wanted} booking request.`, `a ${wanted} booking request`, request ? `a ${request.status} booking request` : 'no booking request');
  } else if (booked && request && account && request.loanAccountNumber !== account.accountNumber) {
    add('BOOKING_REQUEST_MISMATCH', 'The booking request holds a different loan account number than the loan account.', account.accountNumber, request.loanAccountNumber ?? 'none');
  }

  if (!decision) {
    add('DECISION_MISMATCH', 'There is no decision record for this case.', 'a decision record', 'none');
  } else {
    if (booked && decision.outcome === 'decline') add('DECISION_MISMATCH', 'The case is Booked but its decision record is a decline.', 'approve or refer', 'decline');
    if (decision.amount !== null && !same(decision.amount, c.amount)) add('DECISION_MISMATCH', 'The amount in the decision record differs from the application.', money(c.amount), money(decision.amount));
    if (decision.tenorMonths !== null && decision.tenorMonths !== c.tenorMonths) add('DECISION_MISMATCH', 'The tenor in the decision record differs from the application.', `${c.tenorMonths} months`, `${decision.tenorMonths} months`);
    if (booked && decision.outcome === 'refer' && !c.hasApprovedApproval) add('DECISION_MISMATCH', 'The case was referred and Booked but no approver approved it.', 'an approved approval', 'none');
  }
  return out;
}

/** How a Booking failed case ended, from its status. */
export function retryOutcome(status: string): RetryOutcome {
  return status === 'Booking failed' ? 'still_failed' : status === 'Booked' ? 'booked_after_retry' : 'other';
}

type Row = Record<string, string | number | null>;
const by = <T>(rows: Row[], key: string, f: (r: Row) => T): Map<string, T> => new Map(rows.map((r) => [String(r[key]), f(r)]));

/**
 * The booking reconciliation report: a read-only consistency check over our own records (A-S6C-1, AC-S6C-01 to 13).
 * Reads only: no write, no expiry sweep. The queries run in one read-only snapshot so a booking that lands mid-read
 * cannot show up as a difference.
 */
@Injectable()
export class BookingReconciliationService {
  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

  // shortcut: no tenant predicate (one tenant, A14, as the Booking failed queue), no paging and no read model: a full read of the booking cases per call; the simulated data is small (docs/deferrals.md).
  async report(): Promise<BookingReconciliationDto> {
    const qr = this.dataSource.createQueryRunner();
    await qr.connect();
    let r: Row[][];
    try {
      await qr.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
      const cases: Row[] = await qr.query(
        `SELECT a.id, a.status, a.amount::text AS amount, a.tenor_months, a.offered_amount::text AS offered_amount, a.offered_tenor_months,
                (SELECT p.name FROM applicants p WHERE p.id = a.applicant_id) AS applicant_name
           FROM applications a
          WHERE a.status IN ('Pending booking approval', 'Booking failed', 'Booked')
             OR EXISTS (SELECT 1 FROM booking_requests b WHERE b.application_id = a.id)
             OR EXISTS (SELECT 1 FROM sim_loan_accounts l WHERE l.application_id = a.id)
             OR EXISTS (SELECT 1 FROM sim_disbursements d WHERE d.application_id = a.id)
          ORDER BY a.created_at, a.id`,
      );
      const ids = cases.map((c) => String(c.id));
      const q = (sql: string): Promise<Row[]> => qr.query(sql, [ids]);
      r = [
        cases,
        await q(`SELECT application_id, status, loan_account_number, attempts, last_failure_reason FROM booking_requests WHERE application_id = ANY($1::uuid[]) ORDER BY prepared_at, id`),
        await q(`SELECT id, application_id, account_number, principal::text AS principal, tenor_months, total_paid::text AS total_paid FROM sim_loan_accounts WHERE application_id = ANY($1::uuid[])`),
        await q(
          `SELECT s.account_id, count(*)::int AS rows, sum(s.instalment)::text AS instalment_total, sum(s.principal)::text AS principal_total,
                  (array_agg(s.balance ORDER BY s.number DESC))[1]::text AS last_balance
             FROM sim_schedule_rows s JOIN sim_loan_accounts l ON l.id = s.account_id WHERE l.application_id = ANY($1::uuid[]) GROUP BY s.account_id`,
        ),
        await q(`SELECT application_id, account_number, amount::text AS amount FROM sim_disbursements WHERE application_id = ANY($1::uuid[])`),
        await q(
          `SELECT DISTINCT ON (application_id) application_id, outcome, inputs->'application'->>'amount' AS amount, inputs->'application'->>'tenorMonths' AS tenor_months
             FROM decision_records WHERE application_id = ANY($1::uuid[]) ORDER BY application_id, created_at DESC, id DESC`,
        ),
        await q(`SELECT DISTINCT application_id FROM approvals WHERE outcome = 'approved' AND application_id = ANY($1::uuid[])`),
        await q(`SELECT DISTINCT application_id FROM case_history WHERE action = 'Booking failed' AND application_id = ANY($1::uuid[])`),
      ];
      await qr.query('COMMIT');
    } catch (e) {
      await qr.query('ROLLBACK').catch(() => undefined);
      throw e;
    } finally {
      await qr.release();
    }
    const [cases, requests, accounts, schedules, disbursements, decisions, approvals, failedHistory] = r;

    // The newest request wins if there is ever more than one (the later row overwrites in the map).
    const reqByApp = by(requests, 'application_id', (x) => x);
    const accByApp = by(accounts, 'application_id', (x) => x);
    const schedByAccount = by(schedules, 'account_id', (x) => x);
    const disbByApp = by(disbursements, 'application_id', (x) => x);
    const decByApp = by(decisions, 'application_id', (x) => x);
    const approved = new Set(approvals.map((x) => String(x.application_id)));
    const failedIds = new Set(failedHistory.map((x) => String(x.application_id)));

    const mismatches: ReconciliationCaseDto[] = [];
    const failedRows: BookingFailedOutcomeDto[] = [];
    for (const c of cases) {
      const id = String(c.id);
      const status = String(c.status);
      const req = reqByApp.get(id);
      const acc = accByApp.get(id);
      const sch = acc ? schedByAccount.get(String(acc.id)) : undefined;
      const disb = disbByApp.get(id);
      const dec = decByApp.get(id);
      const findings = checkCase({
        applicationId: id,
        status,
        amount: String(c.amount),
        tenorMonths: Number(c.tenor_months),
        offeredAmount: c.offered_amount === null ? null : String(c.offered_amount),
        offeredTenorMonths: c.offered_tenor_months === null ? null : Number(c.offered_tenor_months),
        request: req ? { status: String(req.status), loanAccountNumber: req.loan_account_number === null ? null : String(req.loan_account_number) } : null,
        account: acc ? { accountNumber: String(acc.account_number), principal: String(acc.principal), tenorMonths: Number(acc.tenor_months), totalPaid: String(acc.total_paid) } : null,
        schedule: sch ? { rows: Number(sch.rows), instalmentTotal: String(sch.instalment_total), principalTotal: String(sch.principal_total), lastBalance: String(sch.last_balance) } : null,
        disbursement: disb ? { amount: String(disb.amount), accountNumber: String(disb.account_number) } : null,
        decision: dec ? { outcome: String(dec.outcome), amount: dec.amount === null ? null : String(dec.amount), tenorMonths: dec.tenor_months === null ? null : Number(dec.tenor_months) } : null,
        hasApprovedApproval: approved.has(id),
      });
      const applicantName = c.applicant_name === null ? '' : String(c.applicant_name);
      if (findings.length > 0) mismatches.push({ applicationId: id, applicantName, status, findings });
      if (failedIds.has(id)) {
        failedRows.push({ applicationId: id, applicantName, status, attempts: req ? Number(req.attempts) : 0, lastFailureReason: req?.last_failure_reason ? String(req.last_failure_reason) : '', outcome: retryOutcome(status) });
      }
    }

    return {
      simulated: true,
      basis: RECONCILIATION_BASIS,
      generatedAt: new Date().toISOString(),
      checked: cases.length,
      consistent: cases.length - mismatches.length,
      mismatches,
      failed: {
        total: failedRows.length,
        stillFailed: failedRows.filter((x) => x.outcome === 'still_failed').length,
        bookedAfterRetry: failedRows.filter((x) => x.outcome === 'booked_after_retry').length,
        rows: failedRows,
      },
    };
  }
}
