import { Injectable } from '@nestjs/common';
import type { DocumentStoragePort, PutObjectRequest, StoredObject } from '@whitebank/contracts';

/**
 * The document store in Postgres (`document_blobs`, append-only). Writes on the caller's EntityManager (`context`) so the
 * bytes commit with the version row. Agent A implements it; wave 1 freezes the shape.
 */
@Injectable()
export class DatabaseDocumentStorage implements DocumentStoragePort {
  async put(_request: PutObjectRequest, _context?: unknown): Promise<StoredObject> {
    throw new Error('S5a: not implemented yet');
  }

  async get(_storageKey: string, _context?: unknown): Promise<Uint8Array> {
    throw new Error('S5a: not implemented yet');
  }
}
