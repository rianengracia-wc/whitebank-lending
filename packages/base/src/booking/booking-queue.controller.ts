import { Controller, Get } from '@nestjs/common';
import { Roles } from '@whitebank/core';
import type { BookingFailedRowDto, BookingReconciliationDto } from '@whitebank/core';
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
  bookingFailed(): Promise<BookingFailedRowDto[]> {
    return this.booking.bookingFailedQueue();
  }

  /** The booking reconciliation report: read-only, simulated, a check of our own records (LND-BKG-005, AC-S6C-14). GET only. */
  @Roles('loan_ops', 'loan_ops_supervisor')
  @Get('booking-reconciliation')
  bookingReconciliation(): Promise<BookingReconciliationDto> {
    return this.reconciliation.report();
  }
}
