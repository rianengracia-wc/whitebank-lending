import { DynamicModule, Module } from '@nestjs/common';
import { CollectionsModule } from '../collections/collections.module';
import { BookedLoansService } from '../simulators/booked-loans.service';
import { SimulatorsModule } from '../simulators/simulators.module';
import { BookedLoansController } from './booked-loans.controller';
import { DEMO_MODE, DevController } from './dev.controller';

/** The dev-only endpoint for the simulator switches (ADR-002 R5, A23). Demo mode comes from the environment (DEMO_MODE). */
@Module({})
export class DevModule {
  static register(options: { demoMode: boolean }): DynamicModule {
    return {
      module: DevModule,
      imports: [SimulatorsModule, CollectionsModule],
      controllers: [DevController, BookedLoansController],
      providers: [BookedLoansService, { provide: DEMO_MODE, useValue: options.demoMode }],
    };
  }
}
