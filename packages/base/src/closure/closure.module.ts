import { Module } from '@nestjs/common';
import { ApplicationsModule } from '../applications';
import { ComplianceModule } from '../compliance/compliance.module';
import { HistoryModule } from '../history';
import { ClosureController } from './closure.controller';
import { ClosureService } from './closure.service';
import { ExpiryModule } from './expiry.module';

@Module({
  imports: [ApplicationsModule, HistoryModule, ComplianceModule, ExpiryModule],
  controllers: [ClosureController],
  providers: [ClosureService],
})
export class ClosureModule {}
