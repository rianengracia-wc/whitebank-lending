import type { EntityManager } from 'typeorm';
import type { ApplicationStatus, HistoryEntryDto } from '@whitebank/core';

/**
 * FROZEN CONTRACT (S1 wave 1). The history service is implemented by the access-control group and called by the
 * intake, decision and booking groups. Every state change appends one entry inside the same transaction that
 * changes the state, so a failed change leaves no entry and a successful one always has one (AC-F1-28).
 */
export interface HistoryActor {
  type: 'user' | 'system';
  /** The user's id; absent for the system actor. */
  id?: string;
  name: string;
}

export interface HistoryEntryInput {
  tenantId: string;
  applicationId: string;
  actor: HistoryActor;
  action: string;
  fromStatus: ApplicationStatus | null;
  toStatus: ApplicationStatus | null;
  note?: Record<string, unknown>;
  simulated?: boolean;
}

export interface IHistoryService {
  append(manager: EntityManager, entry: HistoryEntryInput): Promise<void>;
  /** Entries for one application, oldest first. */
  list(applicationId: string): Promise<HistoryEntryDto[]>;
}

export const HISTORY_SERVICE = Symbol('HISTORY_SERVICE');
