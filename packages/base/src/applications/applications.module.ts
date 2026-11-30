import { Module } from '@nestjs/common';
import { ComplianceModule } from '../compliance/compliance.module';
import { DecisionService } from '../decisioning/service';
import { ExpiryModule } from '../closure/expiry.module';
import { HistoryModule } from '../history';
import { SimulatorsModule } from '../simulators';
import { ApplicationsController } from './applications.controller';
import { ApplicationsService } from './applications.service';

/** Intake, case visibility, and the decision, replay and history reads. DecisionService is exported for S2. */

@Module({
  imports: [ExpiryModule, HistoryModule, SimulatorsModule, ComplianceModule],
  controllers: [ApplicationsController],
  providers: [ApplicationsService, DecisionService],
  exports: [ApplicationsService, DecisionService],
})
export class ApplicationsModule {}
