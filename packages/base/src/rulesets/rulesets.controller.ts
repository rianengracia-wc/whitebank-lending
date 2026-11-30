import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Put, Query, Res } from '@nestjs/common';
import { ChangeLogQuery, CurrentUser, Roles, sendTotal, type AuthUser, type HeaderSink } from '@whitebank/core';
import { RuleSetsService } from './rulesets.service';

// An unparseable id is a version that cannot exist: answer 404, not 400.
const Id = () => Param('id', new ParseUUIDPipe({ errorHttpStatusCode: 404 }));

/** Only the credit risk manager and tenant administrator (`manage_rulesets`); the service checks the role again. */
@Roles('credit_risk_manager', 'tenant_admin')
@Controller('rulesets')
export class RuleSetsController {
  constructor(private readonly service: RuleSetsService) {}

  @Get() list(@CurrentUser() user: AuthUser) {
    return this.service.list(user);
  }

  // Declared before ':id' so that "approvers" and "change-log" are not read as ids.
  @Get('approvers') approvers(@CurrentUser() user: AuthUser) {
    return this.service.approvers(user);
  }

  @Get('change-log') async changeLog(@CurrentUser() user: AuthUser, @Query() query: ChangeLogQuery, @Res({ passthrough: true }) res: HeaderSink) {
    const { rows, total } = await this.service.changeLogPage(user, query);
    sendTotal(res, total);
    return rows;
  }

  @Get(':id') get(@CurrentUser() user: AuthUser, @Id() id: string) {
    return this.service.get(user, id);
  }

  @Post() create(@CurrentUser() user: AuthUser, @Body() body: unknown) {
    return this.service.createDraft(user, body);
  }

  @Put(':id') edit(@CurrentUser() user: AuthUser, @Id() id: string, @Body() body: unknown) {
    return this.service.edit(user, id, body);
  }

  @Post(':id/submit') @HttpCode(200) submit(@CurrentUser() user: AuthUser, @Id() id: string) {
    return this.service.submit(user, id);
  }

  @Post(':id/approve') @HttpCode(200) approve(@CurrentUser() user: AuthUser, @Id() id: string) {
    return this.service.approve(user, id);
  }

  @Post(':id/reject') @HttpCode(200) reject(@CurrentUser() user: AuthUser, @Id() id: string, @Body() body: unknown) {
    return this.service.reject(user, id, body);
  }

  @Post(':id/test-run') @HttpCode(200) testRun(@CurrentUser() user: AuthUser, @Id() id: string) {
    return this.service.testRun(user, id);
  }

  @Post(':id/rollback') rollback(@CurrentUser() user: AuthUser, @Id() id: string) {
    return this.service.rollback(user, id);
  }
}
