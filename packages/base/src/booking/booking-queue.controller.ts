import { Controller, Get } from '@nestjs/common';
import { Roles } from '@whitebank/core';
import type { BookingFailedRowDto } from '@whitebank/core';
import { BookingService } from './booking.service';

/** The Booking failed exception queue: loan ops and the supervisor only (AC-S3-23). */
@Controller('queues')
export class BookingQueueController {
  constructor(private readonly booking: BookingService) {}

  @Roles('loan_ops', 'loan_ops_supervisor')
  @Get('booking-failed')
  bookingFailed(): Promise<BookingFailedRowDto[]> {
    return this.booking.bookingFailedQueue();
  }
}
