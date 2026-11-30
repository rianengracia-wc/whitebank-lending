import { DynamicModule, INestApplication, Module } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerModule } from '@nestjs/throttler';
import { AppThrottlerGuard } from './security/throttler.guard';
import { TypeOrmModule } from '@nestjs/typeorm';
import {
  ApplicationsModule,
  ApprovalsModule,
  AuthModule,
  BookingModule,
  CollectionsModule,
  ClosureModule,
  ComplianceModule,
  ConsentsModule,
  DecisioningModule,
  DevModule,
  DocumentsModule,
  IncomeVerificationModule,
  HistoryModule,
  HolidaysModule,
  IntegrationModule,
  RecommendationsModule,
  ReferralModule,
  ReportsModule,
  RuleSetsModule,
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
  /** Lets the demo operator change the simulator switches (DEMO_MODE, A23); off when omitted. */
  demoMode?: boolean;
  /** Timeout, attempts in all and pause for external calls (A21); defaults 2000 ms, 3, 200 ms. */
  portTimeoutMs?: number;
  portMaxAttempts?: number;
  portBackoffMs?: number;
  /** Requests per client IP per window on every route; throttling is off when omitted (tests). */
  throttleLimit?: number;
  throttleTtlMs?: number;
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
        ThrottlerModule.forRoot({
          throttlers: [{ ttl: options.throttleTtlMs ?? 60000, limit: options.throttleLimit ?? 600 }],
          skipIf: () => options.throttleLimit === undefined,
        }),
        HistoryModule,
        IntegrationModule.register({
          timeoutMs: options.portTimeoutMs ?? 2000,
          maxAttempts: options.portMaxAttempts ?? 3,
          backoffMs: options.portBackoffMs ?? 200,
        }),
        SimulatorsModule,
        DevModule.register({ demoMode: options.demoMode ?? false }),
        AuthModule.register({ jwtSecret: options.jwtSecret }),
        DecisioningModule,
        ApplicationsModule,
        BookingModule,
        ClosureModule,
        ReferralModule,
        RecommendationsModule,
        ApprovalsModule,
        TenantSettingsModule,
        HolidaysModule,
        RuleSetsModule,
        ComplianceModule,
        ConsentsModule,
        DocumentsModule,
        IncomeVerificationModule,
        ReportsModule,
        CollectionsModule,
      ],
      controllers: [HealthController],
      providers: [HealthService, { provide: APP_GUARD, useClass: AppThrottlerGuard }],
    };
  }
}

export function configureApp(app: INestApplication): void {
  app.use(requestLogger());
  // S5a: a document travels as base64 text, so a 5 MiB file is about 7 MB of JSON (design D8). The limit applies to every route.
  (app as NestExpressApplication).useBodyParser('json', { limit: '8mb' });
}
