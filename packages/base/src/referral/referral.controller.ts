import { Controller, Get, Query, Res } from '@nestjs/common';
import { CurrentUser, PageQuery, Roles, sendTotal } from '@whitebank/core';
import type { AuthUser, HeaderSink, QueueRowDto } from '@whitebank/core';
import { ReferralService } from './referral.service';

@Controller('queues')
export class ReferralController {
  constructor(private readonly referral: ReferralService) {}

  @Roles('loan_officer')
  @Get('referral')
  async referralQueue(@CurrentUser() user: AuthUser, @Query() page: PageQuery, @Res({ passthrough: true }) res: HeaderSink): Promise<QueueRowDto[]> {
    const { rows, total } = await this.referral.referralQueuePage(user, page);
    sendTotal(res, total);
    return rows;
  }

  @Roles('approver')
  @Get('approval')
  async approvalQueue(@CurrentUser() user: AuthUser, @Query() page: PageQuery, @Res({ passthrough: true }) res: HeaderSink): Promise<QueueRowDto[]> {
    const { rows, total } = await this.referral.approvalQueuePage(user, page);
    sendTotal(res, total);
    return rows;
  }
}