import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { CreateApplicationRequest, CurrentUser, CASE_ROLES, Roles, type AuthUser } from '@whitebank/core';
import { ApplicationsService } from './applications.service';

// An unparseable id is a case that cannot exist: answer 404, not 400.
const Id = () => Param('id', new ParseUUIDPipe({ errorHttpStatusCode: 404 }));

@Controller()
export class ApplicationsController {
  constructor(private readonly service: ApplicationsService) {}

  @Roles('loan_officer') @Get('applicants') applicants() {
    return this.service.listApplicants();
  }

  @Roles('loan_officer') @Get('products') products() {
    return this.service.listProducts();
  }

  @Roles('loan_officer') @Post('applications') create(@CurrentUser() user: AuthUser, @Body() body: CreateApplicationRequest) {
    return this.service.create(user, body);
  }

  @Roles(...CASE_ROLES) @Get('applications') list(@CurrentUser() user: AuthUser) {
    return this.service.list(user);
  }

  @Roles(...CASE_ROLES) @Get('applications/:id') get(@CurrentUser() user: AuthUser, @Id() id: string) {
    return this.service.get(user, id);
  }

  @Roles(...CASE_ROLES) @Get('applications/:id/history') history(@CurrentUser() user: AuthUser, @Id() id: string) {
    return this.service.getHistory(user, id);
  }

  @Roles(...CASE_ROLES) @Get('applications/:id/decision') decision(@CurrentUser() user: AuthUser, @Id() id: string) {
    return this.service.getDecision(user, id);
  }

  @Roles(...CASE_ROLES) @Post('applications/:id/decision/replay') @HttpCode(200) replay(@CurrentUser() user: AuthUser, @Id() id: string) {
    return this.service.replay(user, id);
  }
}
