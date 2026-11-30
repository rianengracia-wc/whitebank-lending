import { HttpException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DEFAULT_TENANT_SETTINGS, tenantDate } from '@whitebank/core';
import type { AuthUser, BookedLoanListDto, MarkMissedInstallmentBody, MarkedInstallmentDto, Paged, PageWindow } from '@whitebank/core';
import { DataSource } from 'typeorm';
import { CollectionsClock } from '../collections/collections.service';
import { TENANT_ID } from '../seed-data';
import { parseMarkInput } from './booked-loans';

/** The demo operator's view of the simulated core's booked loans and the missed marks (S8b). Everything here is simulated; no names are logged. */
@Injectable()
export class BookedLoansService {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    @Inject(CollectionsClock) private readonly clock: CollectionsClock,
  ) {}

  async list(): Promise<BookedLoanListDto> {
    return { simulated: true, items: (await this.listPage()).rows };
  }

  /** One window of the booked loans, oldest first with the account number as tiebreak; the total counts every booked loan (AC-S14A-01, 02, 04). */
  async listPage(page: PageWindow = {}): Promise<Paged<BookedLoanListDto['items'][number]>> {
    const [{ n }]: { n: string }[] = await this.dataSource.query(
      `SELECT count(*) AS n FROM sim_loan_accounts a JOIN applications ap ON ap.id = a.application_id JOIN applicants p ON p.id = ap.applicant_id WHERE a.tenant_id = $1`,
      [TENANT_ID],
    );
    const rows: { account_number: string; application_id: string; name: string; tenor_months: number; missed: number[] | null }[] =
      await this.dataSource.query(
        `SELECT a.account_number, a.application_id, p.name, a.tenor_months,
                (SELECT array_agg(m.installment ORDER BY m.installment) FROM sim_missed_installments m WHERE m.account_number = a.account_number) AS missed
         FROM sim_loan_accounts a
         JOIN applications ap ON ap.id = a.application_id
         JOIN applicants p ON p.id = ap.applicant_id
         WHERE a.tenant_id = $1 ORDER BY a.created_at, a.account_number, a.id
         LIMIT $2::bigint OFFSET $3::bigint`,
        [TENANT_ID, page.limit ?? null, page.offset ?? null],
      );
    return {
      total: Number(n),
      rows: rows.map((r) => ({
        simulated: true as const,
        accountNumber: r.account_number,
        applicationId: r.application_id,
        borrowerName: r.name,
        tenorMonths: r.tenor_months,
        missedInstallments: r.missed ?? [],
      })),
    };
  }

  async markMissed(accountNumber: string, body: MarkMissedInstallmentBody | undefined, user: AuthUser): Promise<MarkedInstallmentDto> {
    return this.dataSource.transaction(async (m) => {
      // The same lock as the feed load, so a mark cannot slip in between a load reading the feed and creating the case.
      await m.query(`SELECT pg_advisory_xact_lock(hashtext('collections_feed_load'))`);
      const [account]: { id: string; tenor_months: number }[] = await m.query(
        `SELECT id, tenor_months FROM sim_loan_accounts WHERE tenant_id = $1 AND account_number = $2`,
        [TENANT_ID, accountNumber],
      );
      if (!account) throw new NotFoundException('There is no booked loan with that account number.');
      const { installment, daysPastDue } = parseMarkInput(body, account.tenor_months);

      const [zoneRow] = await m.query(`SELECT time_zone FROM tenant_settings WHERE tenant_id = $1 AND active ORDER BY version DESC LIMIT 1`, [TENANT_ID]);
      const today = tenantDate(this.clock.now(), zoneRow?.time_zone ?? DEFAULT_TENANT_SETTINGS.timeZone);
      // The amount is the core's own instalment; lending code computes nothing.
      const [row] = await m.query(`SELECT instalment FROM sim_schedule_rows WHERE account_id = $1 AND number = $2`, [account.id, installment]);
      if (!row) throw new NotFoundException('The core has no schedule row for that installment.');
      const inserted: { due: string }[] = await m.query(
        `INSERT INTO sim_missed_installments (account_number, installment, due_date, amount) VALUES ($1,$2,$3::date - $4::int,$5)
         ON CONFLICT DO NOTHING RETURNING to_char(due_date, 'YYYY-MM-DD') AS due`,
        [accountNumber, installment, today, daysPastDue, row.instalment],
      );
      if (inserted.length === 0) {
        throw new HttpException({ message: 'That installment is already marked missed.', code: 'INSTALLMENT_ALREADY_MISSED' }, 409);
      }
      const dueDate = inserted[0].due;

      const [kase] = await m.query(`SELECT id FROM collection_cases WHERE tenant_id = $1 AND account_number = $2`, [TENANT_ID, accountNumber]);
      if (kase) {
        const [u] = await m.query(`SELECT full_name FROM users WHERE id = $1`, [user.id]);
        await m.query(
          `INSERT INTO collection_case_history (tenant_id, case_id, kind, actor_type, actor_name, detail) VALUES ($1,$2,'installment_missed','user',$3,$4)`,
          [TENANT_ID, kase.id, u?.full_name ?? user.username, JSON.stringify({ installment, dueDate, amount: row.instalment })],
        );
      }
      return { simulated: true, accountNumber, installment, daysPastDue, dueDate, amount: row.instalment };
    });
  }
}
