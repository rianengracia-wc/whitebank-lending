import { Injectable, NotImplementedException } from '@nestjs/common';
import type { ApplicationDto, AuthUser, DeclineRequest } from '@whitebank/core';

/**
 * An approver's decision on a recommended case within her limit (LND-WF-004, ADR-003 R2 and R3). The limit comes from
 * the rule set pinned to the application. Above it the approval is refused with 403 and the case is Escalated in the
 * same transaction. Frozen contract; filled in wave 3 (task 4.2).
 */
@Injectable()
export class ApprovalsService {
  approve(_applicationId: string, _user: AuthUser): Promise<ApplicationDto> {
    throw new NotImplementedException('Approvals are implemented in wave 3.');
  }

  decline(_applicationId: string, _body: DeclineRequest, _user: AuthUser): Promise<ApplicationDto> {
    throw new NotImplementedException('Approvals are implemented in wave 3.');
  }
}