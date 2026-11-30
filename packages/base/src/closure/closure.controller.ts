import { Body, Controller, HttpCode, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { CloseCaseRequest, CurrentUser, Roles, type ApplicationDto, type AuthUser } from '@whitebank/core';
import { ClosureService } from './closure.service';

// An unparseable id is a case that cannot exist: answer 404, not 400.
const Id = () => Param('id', new ParseUUIDPipe({ errorHttpStatusCode: 404 }));

@Controller('applications/:id')
export class ClosureController {
  constructor(private readonly closure: ClosureService) {}

  @Roles('loan_officer') @Post('withdraw') @HttpCode(200) withdraw(@Id() id: string, @Body() body: CloseCaseRequest, @CurrentUser() user: AuthUser): Promise<ApplicationDto> {
    return this.closure.close('Withdrawn', id, body.reason, user);
  }

  @Roles('loan_officer') @Post('cancel') @HttpCode(200) cancel(@Id() id: string, @Body() body: CloseCaseRequest, @CurrentUser() user: AuthUser): Promise<ApplicationDto> {
    return this.closure.close('Cancelled', id, body.reason, user);
  }
}
