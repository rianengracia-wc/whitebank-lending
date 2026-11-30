import { z } from 'zod';
import type { AppConfig, DatabaseConfig } from './config.types';

const databaseSchema = z.object({
  DATABASE_URL: z.string().min(1),
});

const schema = databaseSchema
  .extend({
    PORT: z.coerce.number().int().min(1).max(65535).default(3001),
    JWT_SECRET: z.string().min(32),
    DEMO_MODE: z.enum(['true', 'false']).default('false'),
    PORT_TIMEOUT_MS: z.coerce.number().int().min(1).default(2000),
    PORT_MAX_ATTEMPTS: z.coerce.number().int().min(1).max(10).default(3),
    PORT_BACKOFF_MS: z.coerce.number().int().min(0).default(200),
    THROTTLE_LIMIT: z.coerce.number().int().min(1).default(120),
    THROTTLE_TTL_MS: z.coerce.number().int().min(1).default(60000),
    NODE_ENV: z.string().optional(),
    // Names the deployment environment; NODE_ENV is "production" on every hosted one.
    APP_ENV: z.enum(['develop', 'staging']).optional(),
  })
  .superRefine((env, ctx) => {
    if (env.NODE_ENV === 'production' && env.APP_ENV === undefined) {
      ctx.addIssue({ code: 'custom', path: ['APP_ENV'], message: 'required in production' });
    }
    // The .env.example placeholder must never sign tokens in production.
    if (env.NODE_ENV === 'production' && /change-me/i.test(env.JWT_SECRET)) {
      ctx.addIssue({ code: 'custom', path: ['JWT_SECRET'], message: 'placeholder secret' });
    }
  });

function failNaming(issues: { path: PropertyKey[] }[]): never {
  const names = [...new Set(issues.map((i) => String(i.path[0])))];
  // Setting names only: values may be secrets.
  throw new Error(`Invalid or missing configuration: ${names.join(', ')}`);
}

/** Reads every setting the API needs; throws naming each missing or invalid one. */
export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const parsed = schema.safeParse(env);
  if (!parsed.success) failNaming(parsed.error.issues);
  const data = parsed.data;
  return {
    databaseUrl: data.DATABASE_URL,
    port: data.PORT,
    jwtSecret: data.JWT_SECRET,
    demoMode: data.DEMO_MODE === 'true',
    portTimeoutMs: data.PORT_TIMEOUT_MS,
    portMaxAttempts: data.PORT_MAX_ATTEMPTS,
    portBackoffMs: data.PORT_BACKOFF_MS,
    throttleLimit: data.THROTTLE_LIMIT,
    throttleTtlMs: data.THROTTLE_TTL_MS,
    appEnv: data.APP_ENV ?? 'develop',
  };
}

/** Reads only the database setting, for scripts such as migrations and the seed. */
export function loadDatabaseConfig(env: NodeJS.ProcessEnv = process.env): DatabaseConfig {
  const parsed = databaseSchema.safeParse(env);
  if (!parsed.success) failNaming(parsed.error.issues);
  return { databaseUrl: parsed.data.DATABASE_URL };
}
