import { DynamicModule, INestApplication, Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import {
  ApplicationsModule,
  AuthModule,
  BookingModule,
  DecisioningModule,
  HistoryModule,
  SimulatorsModule,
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
 * (S1 contracts freeze: the modules are skeletons until their groups fill them in.)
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
      ],
      controllers: [HealthController],
      providers: [HealthService],
    };
  }
}

export function configureApp(app: INestApplication): void {
  app.use(requestLogger());
}
