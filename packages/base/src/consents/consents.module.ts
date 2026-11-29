import { Module } from '@nestjs/common';
import { ApplicationsModule } from '../applications';
import { ComplianceModule } from '../compliance/compliance.module';
import { HistoryModule } from '../history';
import { ConsentsController } from './consents.controller';
import { ConsentsService } from './consents.service';

@Module({
  imports: [ApplicationsModule, ComplianceModule, HistoryModule],
  controllers: [ConsentsController],
  providers: [ConsentsService],
  exports: [ConsentsService],
})
export class ConsentsModule {}
