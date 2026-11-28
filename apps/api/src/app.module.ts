import { DynamicModule, INestApplication, Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import {
  ApplicationsModule,
  ApprovalsModule,
  AuthModule,
  BookingModule,
  DecisioningModule,
  HistoryModule,
  RecommendationsModule,
  ReferralModule,
  SimulatorsModule,
  TenantSettingsModule,
  dataSourceOptions,
} from '@whitebank/base';
import { requestLogger } from '@whitebank/core';
import { HealthController } from './health/health.controller';
import { HealthService } from './health/health.service';

export interface AppModuleOptions {
  databaseUrl: string;
  /** Signs session tokens (JWT_SECRET). */
  jwtSecret: string;
}

/**
 * Module wiring only: the feature modules live in packages/base and are imported here by the main session.
 */
@Module({})
export class AppModule {
  static register(options: AppModuleOptions): DynamicModule {
    return {
      module: AppModule,
      imports: [
        TypeOrmModule.forRoot({
          ...dataSourceOptions(options.databaseUrl),
          manualInitialization: true,
          autoLoadEntities: true,
        }),
        HistoryModule,
        SimulatorsModule,
        AuthModule.register({ jwtSecret: options.jwtSecret }),
        DecisioningModule,
        ApplicationsModule,
        BookingModule,
        ReferralModule,
        RecommendationsModule,
        ApprovalsModule,
        TenantSettingsModule,
      ],
      controllers: [HealthController],
      providers: [HealthService],
    };
  }
}

export function configureApp(app: INestApplication): void {
  app.use(requestLogger());
}
