import { Inject, Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DOCUMENT_STORAGE_PORT, OCR_PORT, PortUnavailableError, parseOcrResult, type DocumentStoragePort, type OcrPort } from '@whitebank/contracts';
import type { ApplicationStatus, IncomeCheckOutcome } from '@whitebank/core';
import { DataSource } from 'typeorm';
import type { DocumentStoredEvent } from '../documents';
import { ApplicantEntity, ApplicationEntity, IncomeCheckEntity, SimCustomerEntity } from '../entities';
import { HISTORY_SERVICE, type IHistoryService } from '../history';
import { IntegrationService } from '../integration';
import { INCOME_TOLERANCE_PERCENT, compareIncome } from './rules';

const ACTIONS: Record<IncomeCheckOutcome, string> = {
  matches: 'income_check_matched',
  mismatch: 'income_check_mismatch',
  not_read: 'income_check_not_read',
  unavailable: 'income_check_unavailable',
};

/** Reads a stored proof of income with the SIMULATED OCR and records the income check (S5b design decision 4). */
@Injectable()
export class IncomeVerificationService {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    @Inject(OCR_PORT) private readonly ocr: OcrPort,
    @Inject(DOCUMENT_STORAGE_PORT) private readonly storage: DocumentStoragePort,
    @Inject(HISTORY_SERVICE) private readonly history: IHistoryService,
    private readonly integration: IntegrationService,
  ) {}

  async handle(event: DocumentStoredEvent): Promise<void> {
    if (event.documentType !== 'proof_of_income') return;
    const m = this.dataSource.manager;
    const app = await m.findOneBy(ApplicationEntity, { id: event.applicationId });
    if (!app) return;
    // The applicant's income is held on the core customer record (applicants carry only customer_id).
    const applicant = await m.findOneByOrFail(ApplicantEntity, { id: app.applicantId });
    const declared = (await m.findOneByOrFail(SimCustomerEntity, { id: applicant.customerId })).monthlyIncome;

    // The OCR call stays outside any transaction.
    const bytes = await this.storage.get(event.storageKey);
    let stated: string | null = null;
    let outcome: IncomeCheckOutcome;
    try {
      const read = await this.integration.call(
        'ocr',
        () => this.ocr.extract(bytes, { documentType: 'proof_of_income', mediaType: event.mediaType }),
        parseOcrResult,
      );
      stated = read.statedMonthlyIncome;
      outcome = stated === null ? 'not_read' : 'matches';
    } catch (e) {
      if (!(e instanceof PortUnavailableError)) throw e;
      outcome = 'unavailable';
    }
    let difference: string | null = null;
    if (stated !== null) {
      const cmp = compareIncome(stated, declared);
      outcome = cmp.outcome;
      difference = cmp.difference;
    }

    await this.dataSource.transaction(async (tx) => {
      const locked = await tx.getRepository(ApplicationEntity).createQueryBuilder('a').setLock('pessimistic_write').where('a.id = :id', { id: app.id }).getOne();
      if (!locked) return;
      const inserted = await tx
        .createQueryBuilder()
        .insert()
        .into(IncomeCheckEntity)
        .values({
          tenantId: app.tenantId,
          applicationId: app.id,
          versionId: event.versionId,
          outcome,
          statedMonthlyIncome: stated,
          declaredMonthlyIncome: declared,
          difference,
          tolerancePercent: INCOME_TOLERANCE_PERCENT,
          simulated: true,
        })
        .orIgnore()
        .execute();
      if (inserted.raw.length === 0) return; // the hook ran again for this version
      const row = (await tx.query(`SELECT version FROM document_versions WHERE id = $1`, [event.versionId]))[0] as { version: number } | undefined;
      const from = locked.status as ApplicationStatus;
      const refer = outcome === 'mismatch' && from === 'Auto-approved';
      if (refer) await tx.update(ApplicationEntity, { id: app.id, status: 'Auto-approved' }, { status: 'Referred', updatedAt: new Date() });
      await this.history.append(tx, {
        tenantId: app.tenantId,
        applicationId: app.id,
        actor: { type: 'system', name: 'system' },
        action: ACTIONS[outcome],
        fromStatus: from,
        toStatus: refer ? 'Referred' : from,
        note: { documentType: 'proof_of_income', version: row?.version },
        simulated: true,
      });
    });
  }
}
