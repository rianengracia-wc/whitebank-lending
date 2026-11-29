import { Controller, Get } from '@nestjs/common';
import { CurrentUser, Roles } from '@whitebank/core';
import type { AuthUser, QueueRowDto } from '@whitebank/core';
import { ReferralService } from './referral.service';

@Controller('queues')
export class ReferralController {
  constructor(private readonly referral: ReferralService) {}

  @Roles('loan_officer')
  @Get('referral')
  referralQueue(@CurrentUser() user: AuthUser): Promise<QueueRowDto[]> {
    return this.referral.referralQueue(user);
  }

  @Roles('approver')
  @Get('approval')
  approvalQueue(@CurrentUser() user: AuthUser): Promise<QueueRowDto[]> {
    return this.referral.approvalQueue(user);
  }
}