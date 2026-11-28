import { Module } from '@nestjs/common';
import { DecisionService } from '../decisioning/service';
import { HistoryModule } from '../history';
import { SimulatorsModule } from '../simulators';
import { ApplicationsController } from './applications.controller';
import { ApplicationsService } from './applications.service';

/** Intake, case visibility, and the decision, replay and history reads. DecisionService is exported for S2. */
@Module({
  imports: [HistoryModule, SimulatorsModule],
  controllers: [ApplicationsController],
  providers: [ApplicationsService, DecisionService],
  exports: [ApplicationsService, DecisionService],
})
export class ApplicationsModule {}
