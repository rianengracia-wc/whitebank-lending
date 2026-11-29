import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { CASE_ROLES, ConsentRecordsQuery, CurrentUser, RevokeConsentRequest, Roles, type AuthUser, type ConsentRecordsDto, type ConsentsDto } from '@whitebank/core';
import { ConsentsService } from './consents.service';

// An unparseable id is a case that cannot exist: answer 404, not 400.
const Id = () => Param('id', new ParseUUIDPipe({ errorHttpStatusCode: 404 }));

@Controller()
export class ConsentsController {
  constructor(private readonly consents: ConsentsService) {}

  /** Any case-reading role; the service applies the case visibility. */
  @Roles(...CASE_ROLES)
  @Get('applications/:id/consents')
  view(@CurrentUser() user: AuthUser, @Id() id: string): Promise<ConsentsDto> {
    return this.consents.view(user, id);
  }

  @Roles('loan_officer')
  @Post('applications/:id/consents/:type/grant')
  @HttpCode(200)
  grant(@CurrentUser() user: AuthUser, @Id() id: string, @Param('type') type: string): Promise<ConsentsDto> {
    return this.consents.grant(user, id, type);
  }

  @Roles('loan_officer')
  @Post('applications/:id/consents/:type/revoke')
  @HttpCode(200)
  revoke(@CurrentUser() user: AuthUser, @Id() id: string, @Param('type') type: string, @Body() body: RevokeConsentRequest): Promise<ConsentsDto> {
    return this.consents.revoke(user, id, type, body.reason);
  }

  /** Compliance only, read-only: consent records across cases (design decision 11). */
  @Roles('compliance')
  @Get('consent-records')
  records(@Query() query: ConsentRecordsQuery): Promise<ConsentRecordsDto> {
    return this.consents.records(query);
  }
}
