import { Injectable, NotImplementedException } from '@nestjs/common';
import type {
  AuthUser,
  DocumentContentDto,
  DocumentVersionDto,
  DocumentsViewDto,
  ReviewDocumentRequest,
  UploadDocumentRequest,
} from '@whitebank/core';

/**
 * FROZEN SHAPE (S5a wave 1). Agent B implements the bodies: visibility through `ApplicationsService.canSee`, the
 * creation-time checklist, scan before the transaction, version insert under a row lock, review, history entries.
 */
@Injectable()
export class DocumentsService {
  view(_user: AuthUser, _applicationId: string): Promise<DocumentsViewDto> {
    throw new NotImplementedException();
  }

  upload(_user: AuthUser, _applicationId: string, _body: UploadDocumentRequest): Promise<DocumentVersionDto> {
    throw new NotImplementedException();
  }

  content(_user: AuthUser, _applicationId: string, _versionId: string): Promise<DocumentContentDto> {
    throw new NotImplementedException();
  }

  review(_user: AuthUser, _applicationId: string, _versionId: string, _body: ReviewDocumentRequest): Promise<DocumentVersionDto> {
    throw new NotImplementedException();
  }
}
