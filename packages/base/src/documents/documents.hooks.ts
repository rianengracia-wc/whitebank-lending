import { Injectable, Logger } from '@nestjs/common';

/** What a handler learns about a stored upload: ids and the storage key, never the bytes or the file name. */
export interface DocumentStoredEvent {
  applicationId: string;
  versionId: string;
  documentType: string;
  mediaType: string;
  storageKey: string;
}

export type DocumentStoredHandler = (event: DocumentStoredEvent) => Promise<void> | void;

export const DOCUMENT_STORED_HOOK = Symbol('DOCUMENT_STORED_HOOK');

/**
 * The attachment point for S5b (OCR with mismatch flags). Empty by default. `run` is called after the upload has
 * committed; a handler that throws is logged without content and does not undo or fail the upload.
 */
@Injectable()
export class DocumentStoredHooks {
  private readonly handlers: DocumentStoredHandler[] = [];
  private readonly log = new Logger('DocumentStoredHooks');

  register(handler: DocumentStoredHandler): void {
    this.handlers.push(handler);
  }

  async run(event: DocumentStoredEvent): Promise<void> {
    for (const handler of this.handlers) {
      try {
        await handler(event);
      } catch {
        this.log.warn(`A document-stored handler failed for version ${event.versionId}`);
      }
    }
  }
}
