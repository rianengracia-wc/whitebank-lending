import { ServiceUnavailableException, UnprocessableEntityException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import type { VirusScanPort } from '@whitebank/contracts';
import type { AuthUser } from '@whitebank/core';
import { createDataSource } from '../data-source';
import { CaseHistoryEntity, DocumentVersionEntity } from '../entities';
import { HistoryService } from '../history/history.service';
import { IntegrationService } from '../integration';
import { SEED_IDS } from '../seed-data';
import { SimulatedVirusScan } from '../simulators/virus-scan.adapter';
import { SimulatorSwitches } from '../simulators/switches';
import * as testing from '../test-support';
import type { ApplicationsService } from '../applications/applications.service';
import { DocumentStoredHooks, type DocumentStoredEvent } from './documents.hooks';
import { DocumentsService } from './documents.service';
import { DatabaseDocumentStorage } from './storage';

const PAOLO: AuthUser = { id: SEED_IDS.paolo, username: 'paolo', role: 'loan_officer' };
const PDF = Buffer.concat([Buffer.from('%PDF-1.4\n'), Buffer.from('hello')]);
const upload = (content: Buffer, documentType: 'valid_id' | 'other' = 'valid_id') => ({ documentType, fileName: 'secret-name.pdf', contentBase64: content.toString('base64') });
const EICAR = Buffer.from('%PDF-1.4\nX5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*');

describe('DocumentsService (LND-DOC-001, 003, 006, PC-004)', () => {
  let ds: DataSource;
  let hooks: DocumentStoredHooks;
  let scan: VirusScanPort;
  let service: DocumentsService;
  let appId: string;
  const events: DocumentStoredEvent[] = [];

  beforeAll(async () => {
    if (!process.env.DATABASE_URL) return;
    ds = createDataSource(process.env.DATABASE_URL);
    await ds.initialize();
  });
  afterAll(async () => {
    if (ds?.isInitialized) await ds.destroy();
  });
  beforeEach(async () => {
    if (!ds) return;
    await testing.resetAndSeed(ds);
    appId = await testing.createApplicationInStatus(ds, { status: 'Referred' });
    events.length = 0;
    hooks = new DocumentStoredHooks();
    hooks.register((e) => void events.push(e));
    const real = new SimulatedVirusScan(new SimulatorSwitches());
    scan = { scan: (b) => real.scan(b) };
    service = new DocumentsService(
      ds,
      { scan: (b) => scan.scan(b) },
      new DatabaseDocumentStorage(ds),
      new HistoryService(ds.getRepository(CaseHistoryEntity)),
      { canSee: async () => true } as unknown as ApplicationsService,
      new IntegrationService({ timeoutMs: 2000, maxAttempts: 1, backoffMs: 0 }),
      hooks,
    );
  });

  const history = (action: string) => ds.manager.countBy(CaseHistoryEntity, { applicationId: appId, action });

  testing.itWithDb('AC-S5A-24: the hook runs once after a stored upload, with ids and storage key only', async () => {
    const dto = await service.upload(PAOLO, appId, upload(PDF));
    expect(events).toHaveLength(1);
    expect(Object.keys(events[0]).sort()).toEqual(['applicationId', 'documentType', 'mediaType', 'storageKey', 'versionId']);
    expect(events[0]).toMatchObject({ applicationId: appId, versionId: dto.id, documentType: 'valid_id', mediaType: 'application/pdf' });
    expect(JSON.stringify(events[0])).not.toContain('secret-name');
  });

  testing.itWithDb('AC-S5A-24: the hook is not called after a refused or a failed upload', async () => {
    await expect(service.upload(PAOLO, appId, upload(EICAR))).rejects.toBeInstanceOf(UnprocessableEntityException);
    scan = {
      scan: async () => {
        throw new Error('down');
      },
    };
    await expect(service.upload(PAOLO, appId, upload(PDF))).rejects.toBeInstanceOf(ServiceUnavailableException);
    expect(events).toHaveLength(0);
    expect(await ds.manager.countBy(DocumentVersionEntity, { applicationId: appId })).toBe(0);
    expect(await history('document_upload_refused')).toBe(1);
    expect(await history('document_upload_failed')).toBe(1);
  });

  testing.itWithDb('AC-S5A-24: a throwing handler leaves the upload stored', async () => {
    hooks.register(() => {
      throw new Error('boom');
    });
    await service.upload(PAOLO, appId, upload(PDF));
    expect(await ds.manager.countBy(DocumentVersionEntity, { applicationId: appId })).toBe(1);
  });

  testing.itWithDb('AC-S5A-13: versions are numbered per type and the view lists them oldest first', async () => {
    await service.upload(PAOLO, appId, upload(PDF));
    const second = await service.upload(PAOLO, appId, upload(PDF));
    await service.upload(PAOLO, appId, upload(PDF, 'other'));
    expect(second.version).toBe(2);
    const view = await service.view(PAOLO, appId);
    expect(view.required.find((g) => g.documentType === 'valid_id')!.versions.map((v) => v.version)).toEqual([1, 2]);
    expect(view.additional.find((g) => g.documentType === 'other')!.versions).toHaveLength(1);
    expect(view.total).toBe(view.required.length);
  });

  testing.itWithDb('AC-S5A-02: the checklist version is the one in force when the case was created', async () => {
    await ds.query(
      `INSERT INTO document_checklists (tenant_id, product_id, version, items)
       SELECT tenant_id, product_id, 'v2', '[]'::jsonb FROM document_checklists LIMIT 1`,
    );
    const view = await service.view(PAOLO, appId);
    expect(view.checklistVersion).toBe('v1');
    expect(view.required.length).toBeGreaterThan(0);
    expect((await service.view(PAOLO, appId)).required).toEqual(view.required);
  });
});
