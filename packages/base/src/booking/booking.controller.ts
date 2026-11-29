import { Controller, Get, Headers, HttpCode, Param, Post } from '@nestjs/common';
import { CASE_ROLES, CurrentUser, Roles } from '@whitebank/core';
import type { ApplicationDto, AuthUser, LoanDto } from '@whitebank/core';
import { BookingService } from './booking.service';

@Controller('applications/:id')
export class BookingController {
  constructor(private readonly booking: BookingService) {}

  @Roles('loan_officer')
  @Post('accept-offer')
  @HttpCode(200)
  acceptOffer(@Param('id') id: string, @CurrentUser() user: AuthUser): Promise<ApplicationDto> {
    return this.booking.acceptOffer(id, user);
  }

  @Roles('loan_ops', 'loan_ops_supervisor')
  @Post('booking')
  prepare(@Param('id') id: string, @CurrentUser() user: AuthUser): Promise<ApplicationDto> {
    return this.booking.prepare(id, user);
  }

  @Roles('loan_ops_supervisor')
  @Post('booking/approve')
  @HttpCode(200)
  approve(@Param('id') id: string, @CurrentUser() user: AuthUser, @Headers('idempotency-key') key?: string): Promise<LoanDto> {
    return this.booking.approve(id, user, key);
  }

  @Roles('loan_ops')
  @Post('booking/retry')
  @HttpCode(200)
  retry(@Param('id') id: string, @CurrentUser() user: AuthUser, @Headers('idempotency-key') key?: string): Promise<LoanDto> {
    return this.booking.retry(id, user, key);
  }

  /** Any case-reading role; the service decides who may see the case. */
  @Roles(...CASE_ROLES)
  @Get('loan')
  loan(@Param('id') id: string, @CurrentUser() user: AuthUser): Promise<LoanDto> {
    return this.booking.getLoan(id, user);
  }
}
