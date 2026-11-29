import { createHash, randomUUID } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import type { DocumentStoragePort, PutObjectRequest, StoredObject } from '@whitebank/contracts';
import { DataSource, EntityManager } from 'typeorm';

/**
 * The document store in Postgres (`document_blobs`, append-only). Writes on the caller's EntityManager (`context`) so the
 * bytes commit with the version row.
 */
@Injectable()
export class DatabaseDocumentStorage implements DocumentStoragePort {
  constructor(@Inject(DataSource) private readonly dataSource: DataSource) {}

  private manager(context?: unknown): EntityManager {
    return context instanceof EntityManager ? context : this.dataSource.manager;
  }

  async put(request: PutObjectRequest, context?: unknown): Promise<StoredObject> {
    const content = Buffer.from(request.content);
    const storageKey = `${request.tenantId}/${request.applicationId}/${randomUUID()}`;
    const sha256 = createHash('sha256').update(content).digest('hex');
    // Raw SQL: DocumentBlobEntity is not in ALL_ENTITIES yet, and the table is append-only anyway.
    await this.manager(context).query(
      `INSERT INTO document_blobs (storage_key, tenant_id, content, size_bytes, sha256) VALUES ($1,$2,$3,$4,$5)`,
      [storageKey, request.tenantId, content, content.length, sha256],
    );
    return { storageKey, sha256, sizeBytes: content.length };
  }

  async get(storageKey: string, context?: unknown): Promise<Uint8Array> {
    const rows: { content: Buffer }[] = await this.manager(context).query(`SELECT content FROM document_blobs WHERE storage_key = $1`, [storageKey]);
    if (rows.length === 0) throw new Error('The stored document was not found.');
    return rows[0].content;
  }
}
