import { Controller, Get, Query, Res } from '@nestjs/common';
import { PageQuery, Roles, sendTotal } from '@whitebank/core';
import type { BookingFailedRowDto, BookingReconciliationDto, HeaderSink } from '@whitebank/core';
import { BookingReconciliationService } from './booking-reconciliation.service';
import { BookingService } from './booking.service';

/** The Booking failed exception queue: loan ops and the supervisor only (AC-S3-23). */
@Controller('queues')
export class BookingQueueController {
  constructor(
    private readonly booking: BookingService,
    private readonly reconciliation: BookingReconciliationService,
  ) {}

  @Roles('loan_ops', 'loan_ops_supervisor')
  @Get('booking-failed')
  async bookingFailed(@Query() page: PageQuery, @Res({ passthrough: true }) res: HeaderSink): Promise<BookingFailedRowDto[]> {
    const { rows, total } = await this.booking.bookingFailedQueuePage(page);
    sendTotal(res, total);
    return rows;
  }

  /** The booking reconciliation report: read-only, simulated, a check of our own records (LND-BKG-005, AC-S6C-14). GET only. */
  @Roles('loan_ops', 'loan_ops_supervisor')
  @Get('booking-reconciliation')
  bookingReconciliation(): Promise<BookingReconciliationDto> {
    return this.reconciliation.report();
  }
}
