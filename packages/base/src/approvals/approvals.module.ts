import { Module } from '@nestjs/common';
import { ApplicationsModule } from '../applications';
import { HistoryModule } from '../history';
import { TenantSettingsModule } from '../tenant-settings/tenant-settings.module';
import { ApprovalsController } from './approvals.controller';
import { ApprovalsService } from './approvals.service';

@Module({
  imports: [ApplicationsModule, HistoryModule, TenantSettingsModule],
  controllers: [ApprovalsController],
  providers: [ApprovalsService],
  exports: [ApprovalsService],
})
export class ApprovalsModule {}
