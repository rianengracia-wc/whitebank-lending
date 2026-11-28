import { z } from 'zod';
import type { AppConfig, DatabaseConfig } from './config.types';

const databaseSchema = z.object({
  DATABASE_URL: z.string().min(1),
});

const schema = databaseSchema.extend({
  PORT: z.coerce.number().int().min(1).max(65535).default(3001),
  JWT_SECRET: z.string().min(16),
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
  return { databaseUrl: data.DATABASE_URL, port: data.PORT, jwtSecret: data.JWT_SECRET };
}

/** Reads only the database setting, for scripts such as migrations and the seed. */
export function loadDatabaseConfig(env: NodeJS.ProcessEnv = process.env): DatabaseConfig {
  const parsed = databaseSchema.safeParse(env);
  if (!parsed.success) failNaming(parsed.error.issues);
  return { databaseUrl: parsed.data.DATABASE_URL };
}
