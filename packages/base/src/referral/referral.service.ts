import { Injectable, NotImplementedException } from '@nestjs/common';
import type { AuthUser, QueueRowDto } from '@whitebank/core';

/** The role queues (LND-WF-002, Partial: role queues only). Frozen contract; filled in wave 2 (task 3.4). */
@Injectable()
export class ReferralService {
  /** Referred cases for the loan officer, oldest first. */
  referralQueue(_user: AuthUser): Promise<QueueRowDto[]> {
    throw new NotImplementedException('The referral queue is implemented in wave 2.');
  }

  /** Cases that have a recommendation, for the approver, with the limit headroom. */
  approvalQueue(_user: AuthUser): Promise<QueueRowDto[]> {
    throw new NotImplementedException('The approval queue is implemented in wave 2.');
  }
}