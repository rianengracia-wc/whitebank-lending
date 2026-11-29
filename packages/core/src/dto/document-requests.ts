import { IsIn, IsNotEmpty, IsOptional, IsString, MaxLength, MinLength, ValidateIf } from 'class-validator';
import {
  DOCUMENT_TYPES,
  MAX_DOCUMENT_BASE64_LENGTH,
  MIN_REJECT_REASON_LENGTH,
  REVIEW_DECISIONS,
  type DocumentType,
  type ReviewDecision,
} from '../shared/documents';

/** The file travels as base64 text because the staff proxy forwards text (design D8). The API decodes and checks it. */
export class UploadDocumentRequest {
  @IsIn(DOCUMENT_TYPES as readonly string[]) documentType!: DocumentType;
  @IsString() @IsNotEmpty() @MaxLength(255) fileName!: string;
  @IsString() @IsNotEmpty() @MaxLength(MAX_DOCUMENT_BASE64_LENGTH) contentBase64!: string;
}

export class ReviewDocumentRequest {
  @IsIn(REVIEW_DECISIONS as readonly string[]) decision!: ReviewDecision;
  /** Required, at least 10 characters, for a rejection (AC-S5A-14). */
  @ValidateIf((o: ReviewDocumentRequest) => o.decision === 'rejected') @IsString() @MinLength(MIN_REJECT_REASON_LENGTH) @MaxLength(500) reason?: string;
  @IsOptional() @IsString() @MaxLength(500) note?: string;
}
