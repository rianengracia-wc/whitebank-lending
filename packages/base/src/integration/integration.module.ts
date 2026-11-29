import { DynamicModule, Global, Module } from '@nestjs/common';
import { INTEGRATION_SETTINGS, IntegrationService, type IntegrationSettings } from './integration.service';

/** Global so the decision and booking modules share one helper and one set of settings. */
@Global()
@Module({})
export class IntegrationModule {
  static register(settings: IntegrationSettings): DynamicModule {
    return {
      module: IntegrationModule,
      providers: [{ provide: INTEGRATION_SETTINGS, useValue: settings }, IntegrationService],
      exports: [IntegrationService],
    };
  }
}
