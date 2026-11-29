import { ConflictException, ForbiddenException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { ValidationFailedException, can, isWithdrawable, type ApplicationDto, type ApplicationStatus, type AuthUser } from '@whitebank/core';
import { ApplicationsService } from '../applications';
import { ComplianceService } from '../compliance';
import { ApplicationEntity, UserEntity } from '../entities';
import { HISTORY_SERVICE, type IHistoryService } from '../history';
import { ExpiryService } from './expiry.service';

export type ClosureKind = 'Withdrawn' | 'Cancelled';

/** Withdrawal and cancellation of an open case by a loan officer, with a reason (LND-WF-012, A52). */
@Injectable()
export class ClosureService {
  constructor(
    @Inject(DataSource) private readonly dataSource: DataSource,
    @Inject(HISTORY_SERVICE) private readonly history: IHistoryService,
    private readonly applications: ApplicationsService,
    private readonly compliance: ComplianceService,
    private readonly expiry: ExpiryService,
  ) {}

  async close(kind: ClosureKind, id: string, reason: string, user: AuthUser): Promise<ApplicationDto> {
    // The controller already limits the routes to the loan officer; the rule is repeated here so another caller cannot bypass it (ADR-003 R2).
    if (!can(user.role, 'close_case')) throw new ForbiddenException('Only a loan officer can withdraw or cancel a case.');
    const text = reason.trim();
    if (!text || text.length > 500) throw new ValidationFailedException([{ field: 'reason', message: 'Give a reason of 1 to 500 characters' }]);
    // A lapsed offer is Expired before the status check below, so the answer names what the case really is.
    await this.expiry.expireDue();
    await this.dataSource.transaction(async (m) => {
      const app = await m.getRepository(ApplicationEntity).createQueryBuilder('a').setLock('pessimistic_write').where('a.id = :id', { id }).getOne();
      if (!app) throw new NotFoundException('That application does not exist.');
      await this.compliance.assertWritable(m, id);
      const from = app.status as ApplicationStatus;
      if (!isWithdrawable(from)) throw new ConflictException(`A case that is ${from} cannot be ${kind.toLowerCase()}.`);
      const now = new Date();
      await m.update(ApplicationEntity, { id }, { status: kind, closedReason: text, closedBy: user.id, closedAt: now, updatedAt: now });
      const actor = await m.findOneBy(UserEntity, { id: user.id });
      await this.history.append(m, {
        tenantId: app.tenantId,
        applicationId: id,
        actor: { type: 'user', id: user.id, name: actor?.fullName ?? user.username },
        action: kind,
        fromStatus: from,
        toStatus: kind,
        note: { reason: text },
      });
    });
    return this.applications.get(user, id);
  }
}
