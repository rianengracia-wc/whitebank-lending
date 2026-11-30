import { Body, Controller, ForbiddenException, Get, Inject, Param, Post, Query, Res } from '@nestjs/common';
import { CurrentUser, PageQuery, Roles, sendTotal } from '@whitebank/core';
import type { AuthUser, BookedLoanListDto, HeaderSink, MarkMissedInstallmentBody, MarkedInstallmentDto } from '@whitebank/core';
import { BookedLoansService } from '../simulators/booked-loans.service';
import { DEMO_MODE } from './dev.controller';

/** S8b: the demo operator's booked loans and missed-installment marks. Demo mode only, like the simulator switches. */
@Controller('dev/booked-loans')
export class BookedLoansController {
  constructor(
    private readonly loans: BookedLoansService,
    @Inject(DEMO_MODE) private readonly demoMode: boolean,
  ) {}

  @Roles('demo_operator')
  @Get()
  async list(@Query() page: PageQuery, @Res({ passthrough: true }) res: HeaderSink): Promise<BookedLoanListDto> {
    this.requireDemoMode();
    const { rows, total } = await this.loans.listPage(page);
    sendTotal(res, total);
    return { simulated: true, items: rows };
  }

  @Roles('demo_operator')
  @Post(':accountNumber/missed-installments')
  mark(@Param('accountNumber') accountNumber: string, @Body() body: MarkMissedInstallmentBody, @CurrentUser() user: AuthUser): Promise<MarkedInstallmentDto> {
    this.requireDemoMode();
    return this.loans.markMissed(accountNumber, body, user);
  }

  private requireDemoMode(): void {
    if (!this.demoMode) throw new ForbiddenException('Demo mode is off: booked loans cannot be changed.');
  }
}
