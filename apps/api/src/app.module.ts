import { DynamicModule, INestApplication, Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { dataSourceOptions } from '@whitebank/base';
import { requestLogger } from '@whitebank/core';
import { HealthController } from './health/health.controller';
import { HealthService } from './health/health.service';

@Module({})
export class AppModule {
  static register(databaseUrl: string): DynamicModule {
    return {
      module: AppModule,
      imports: [
        TypeOrmModule.forRoot({
          ...dataSourceOptions(databaseUrl),
          manualInitialization: true,
          autoLoadEntities: true,
        }),
      ],
      controllers: [HealthController],
      providers: [HealthService],
    };
  }
}

export function configureApp(app: INestApplication): void {
  app.use(requestLogger());
}
