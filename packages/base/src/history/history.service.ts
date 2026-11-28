import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import type { EntityManager, Repository } from 'typeorm';
import type { ApplicationStatus, HistoryEntryDto } from '@whitebank/core';
import { CaseHistoryEntity } from '../entities';
import type { HistoryEntryInput, IHistoryService } from './history.types';

/** Append-only by design (ADR-005): there is no update or delete method, and the database refuses both. */
@Injectable()
export class HistoryService implements IHistoryService {
  constructor(@InjectRepository(CaseHistoryEntity) private readonly history: Repository<CaseHistoryEntity>) {}

  /** Runs on the caller's manager, so the entry commits or rolls back with the state change. */
  async append(manager: EntityManager, entry: HistoryEntryInput): Promise<void> {
    await manager.insert(CaseHistoryEntity, {
      tenantId: entry.tenantId,
      applicationId: entry.applicationId,
      actorType: entry.actor.type,
      actorId: entry.actor.id ?? null,
      actorName: entry.actor.name,
      action: entry.action,
      fromStatus: entry.fromStatus,
      toStatus: entry.toStatus,
      note: (entry.note ?? null) as CaseHistoryEntity['note'] & object,
      simulated: entry.simulated ?? false,
    });
  }

  async list(applicationId: string): Promise<HistoryEntryDto[]> {
    const rows = await this.history.find({ where: { applicationId }, order: { createdAt: 'ASC', id: 'ASC' } });
    return rows.map((r) => ({
      id: r.id,
      applicationId: r.applicationId,
      actorType: r.actorType as 'user' | 'system',
      actorName: r.actorName,
      action: r.action,
      fromStatus: r.fromStatus as ApplicationStatus | null,
      toStatus: r.toStatus as ApplicationStatus | null,
      note: r.note,
      simulated: r.simulated,
      createdAt: r.createdAt.toISOString(),
    }));
  }
}
