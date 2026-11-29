import { DynamicModule, Module } from '@nestjs/common';
import { SimulatorsModule } from '../simulators/simulators.module';
import { DEMO_MODE, DevController } from './dev.controller';

/** The dev-only endpoint for the simulator switches (ADR-002 R5, A23). Demo mode comes from the environment (DEMO_MODE). */
@Module({})
export class DevModule {
  static register(options: { demoMode: boolean }): DynamicModule {
    return {
      module: DevModule,
      imports: [SimulatorsModule],
      controllers: [DevController],
      providers: [{ provide: DEMO_MODE, useValue: options.demoMode }],
    };
  }
}
