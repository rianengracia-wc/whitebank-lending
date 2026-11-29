import { Injectable, NotImplementedException } from '@nestjs/common';
import type { ComplianceDetailDto, ComplianceRowDto } from '@whitebank/core';
import type { EntityManager } from 'typeorm';
import type { ApplicationEntity, DecisionRecordEntity } from '../entities';

/**
 * Compliance escalation of a sanctions decline (design D9). The bodies are filled in section 4; these are the frozen
 * signatures. `escalate` is called by DecisionService.record and `assertWritable` by the recommendation, approval,
 * offer and booking actions, both wired by the main session after the owning sections merge (waves 3b).
 */
@Injectable()
export class ComplianceService {
  /** Stores the escalation row and its history entry in the decision's own transaction. */
  async escalate(_m: EntityManager, _app: ApplicationEntity, _record: DecisionRecordEntity): Promise<void> {
    throw new NotImplementedException('Task 4.1');
  }

  /** Throws 409 "This case is under Compliance review and is read-only." when the case is escalated. */
  async assertWritable(_m: EntityManager, _applicationId: string): Promise<void> {
    // No-op until task 4.1: nothing is escalated yet, so no case is read-only.
  }

  queue(): Promise<ComplianceRowDto[]> {
    throw new NotImplementedException('Task 4.2');
  }

  detail(_applicationId: string): Promise<ComplianceDetailDto> {
    throw new NotImplementedException('Task 4.2');
  }
}
