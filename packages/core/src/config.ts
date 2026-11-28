import { z } from 'zod';
import type { AppConfig } from './config.types';

const schema = z.object({
  DATABASE_URL: z.string().min(1),
  PORT: z.coerce.number().int().min(1).max(65535).default(3001),
});

/** Reads settings from the environment; throws naming each missing or invalid setting. */
export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const parsed = schema.safeParse(env);
  if (!parsed.success) {
    const names = [...new Set(parsed.error.issues.map((i) => String(i.path[0])))];
    // Setting names only: values may be secrets.
    throw new Error(`Invalid or missing configuration: ${names.join(', ')}`);
  }
  return { databaseUrl: parsed.data.DATABASE_URL, port: parsed.data.PORT };
}
