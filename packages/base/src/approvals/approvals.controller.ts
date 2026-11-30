import { Body, Controller, HttpCode, Param, Post } from '@nestjs/common';
import { CurrentUser, DeclineRequest, Roles } from '@whitebank/core';
import type { ApplicationDto, AuthUser } from '@whitebank/core';
import { ApprovalsService } from './approvals.service';

@Controller('applications/:id')
export class ApprovalsController {
  constructor(private readonly approvals: ApprovalsService) {}

  @Roles('approver')
  @Post('approval')
  @HttpCode(200)
  approve(@Param('id') id: string, @CurrentUser() user: AuthUser): Promise<ApplicationDto> {
    return this.approvals.approve(id, user);
  }

  @Roles('approver')
  @Post('decline')
  @HttpCode(200)
  decline(@Param('id') id: string, @Body() body: DeclineRequest, @CurrentUser() user: AuthUser): Promise<ApplicationDto> {
    return this.approvals.decline(id, body, user);
  }
}