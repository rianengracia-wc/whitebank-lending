import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { CurrentUser, ReviewDocumentRequest, ROLES, Roles, UploadDocumentRequest, can, type AuthUser } from '@whitebank/core';
import { DocumentsService } from './documents.service';

// An unparseable id is a case or version that cannot exist: answer 404, not 400.
const Uuid = (name: string) => Param(name, new ParseUUIDPipe({ errorHttpStatusCode: 404 }));

const READERS = ROLES.filter((r) => can(r, 'view_documents'));

/** Roles are checked here and again in the service, which also applies case visibility (ADR-003 R1). */
@Controller()
export class DocumentsController {
  constructor(private readonly documents: DocumentsService) {}

  @Roles(...READERS) @Get('applications/:id/documents') view(@CurrentUser() user: AuthUser, @Uuid('id') id: string) {
    return this.documents.view(user, id);
  }

  @Roles('loan_officer') @Post('applications/:id/documents') upload(@CurrentUser() user: AuthUser, @Uuid('id') id: string, @Body() body: UploadDocumentRequest) {
    return this.documents.upload(user, id, body);
  }

  @Roles(...READERS) @Get('applications/:id/documents/:versionId/content') content(
    @CurrentUser() user: AuthUser,
    @Uuid('id') id: string,
    @Uuid('versionId') versionId: string,
  ) {
    return this.documents.content(user, id, versionId);
  }

  @Roles('loan_officer') @Post('applications/:id/documents/:versionId/review') @HttpCode(200) review(
    @CurrentUser() user: AuthUser,
    @Uuid('id') id: string,
    @Uuid('versionId') versionId: string,
    @Body() body: ReviewDocumentRequest,
  ) {
    return this.documents.review(user, id, versionId, body);
  }
}
