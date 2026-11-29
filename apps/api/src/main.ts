import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { loadConfig } from '@whitebank/core';
import { AppModule, configureApp } from './app.module';
import { loadDotEnv } from './env';

async function bootstrap(): Promise<void> {
  loadDotEnv();
  let config;
  try {
    config = loadConfig();
  } catch (e) {
    console.error((e as Error).message);
    process.exit(1);
  }
  const app = await NestFactory.create(AppModule.register({
      databaseUrl: config.databaseUrl,
      jwtSecret: config.jwtSecret,
      demoMode: config.demoMode,
      portTimeoutMs: config.portTimeoutMs,
      portMaxAttempts: config.portMaxAttempts,
      portBackoffMs: config.portBackoffMs,
    }));
  configureApp(app);
  app.enableShutdownHooks();
  await app.listen(config.port);
}

void bootstrap();
