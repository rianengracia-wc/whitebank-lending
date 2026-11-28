import { spawnSync } from 'node:child_process';
import { join } from 'node:path';

export const UNREACHABLE_URL = 'postgres://wb:topsecretpw@127.0.0.1:1/whitebank';

export const TEST_JWT_SECRET = 'a-test-secret-at-least-16-chars';

/** Options for AppModule.register in tests. */
export const testAppOptions = (databaseUrl: string) => ({ databaseUrl, jwtSecret: TEST_JWT_SECRET });

/**
 * Tests that need a real database: run when DATABASE_URL is set; skipped with a
 * warning locally; fail when CI is 'true' and DATABASE_URL is missing.
 */
export function itWithDb(name: string, fn: jest.ProvidesCallback): void {
  if (process.env.DATABASE_URL) return void it(name, fn);
  if (process.env.CI === 'true') {
    return void it(name, () => {
      throw new Error('DATABASE_URL is required when CI is true');
    });
  }
  console.warn(`WARNING: DATABASE_URL not set, SKIPPING database test: ${name}`);
  it.skip(name, fn);
}

/** Runs a ts file of this app in a child process (real exit code, stdout, stderr). */
export function runScript(file: string, args: string[], env: Record<string, string>) {
  return spawnSync(
    process.execPath,
    ['-r', 'ts-node/register/transpile-only', join(__dirname, file), ...args],
    { env: { ...process.env, ...env }, encoding: 'utf8', timeout: 30000, cwd: join(__dirname, '..') },
  );
}
