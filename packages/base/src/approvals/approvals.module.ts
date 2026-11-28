import { Module } from '@nestjs/common';
import { ApplicationsModule } from '../applications';
import { HistoryModule } from '../history';
import { ApprovalsController } from './approvals.controller';
import { ApprovalsService } from './approvals.service';

@Module({
  imports: [ApplicationsModule, HistoryModule],
  controllers: [ApprovalsController],
  providers: [ApprovalsService],
  exports: [ApprovalsService],
})
export class ApprovalsModule {}
