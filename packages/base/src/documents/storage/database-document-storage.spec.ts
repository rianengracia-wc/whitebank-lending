import { randomUUID } from 'node:crypto';
import { DataSource } from 'typeorm';
import { createDataSource } from '../../data-source';
import { TENANT_ID } from '../../seed-data';
import { itWithDb, resetAndSeed } from '../../test-support';
import { DatabaseDocumentStorage } from './database-document-storage';

describe('DatabaseDocumentStorage (LND-DOC-006)', () => {
  let ds: DataSource;
  let storage: DatabaseDocumentStorage;
  const req = (content: Buffer, applicationId = randomUUID()) => ({ tenantId: TENANT_ID, applicationId, content });

  beforeAll(async () => {
    if (!process.env.DATABASE_URL) return;
    ds = createDataSource(process.env.DATABASE_URL);
    await ds.initialize();
    await resetAndSeed(ds);
    storage = new DatabaseDocumentStorage(ds);
  });
  afterAll(async () => {
    if (ds?.isInitialized) await ds.destroy();
  });

  itWithDb('round trips the bytes and reports size and sha256', async () => {
    const bytes = Buffer.from([0, 1, 2, 250, 255]);
    const stored = await storage.put(req(bytes));
    expect(stored.sizeBytes).toBe(5);
    expect(stored.sha256).toMatch(/^[0-9a-f]{64}$/);
    expect(Buffer.from(await storage.get(stored.storageKey)).equals(bytes)).toBe(true);
  });

  itWithDb('two puts for the same case give two keys and both stay; a missing key throws', async () => {
    const app = randomUUID();
    const a = await storage.put(req(Buffer.from('a'), app));
    const b = await storage.put(req(Buffer.from('a'), app));
    expect(a.storageKey).not.toBe(b.storageKey);
    expect(a.storageKey.startsWith(`${TENANT_ID}/${app}/`)).toBe(true);
    expect(Buffer.from(await storage.get(a.storageKey)).toString()).toBe('a');
    expect(Buffer.from(await storage.get(b.storageKey)).toString()).toBe('a');
    await expect(storage.get('nope')).rejects.toThrow();
  });

  itWithDb('writes on the caller transaction and rolls back with it', async () => {
    let key = '';
    await ds
      .transaction(async (m) => {
        key = (await storage.put(req(Buffer.from('t')), m)).storageKey;
        throw new Error('abort');
      })
      .catch(() => undefined);
    await expect(storage.get(key)).rejects.toThrow();
  });

  itWithDb('the database refuses an UPDATE or DELETE on document_blobs', async () => {
    const { storageKey } = await storage.put(req(Buffer.from('x')));
    await expect(ds.query(`UPDATE document_blobs SET sha256 = 'x' WHERE storage_key = $1`, [storageKey])).rejects.toThrow(/append-only/);
    await expect(ds.query(`DELETE FROM document_blobs WHERE storage_key = $1`, [storageKey])).rejects.toThrow(/append-only/);
  });
});
