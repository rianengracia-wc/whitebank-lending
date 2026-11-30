import { createDataSource } from '@whitebank/base';
import { loadDatabaseConfig } from '@whitebank/core';
import { loadDotEnv } from './env';

/** migration:run and migration:revert. (migration:generate uses the TypeORM CLI directly.) */
async function main(command: string): Promise<void> {
  if (command !== 'run' && command !== 'revert') {
    console.error(`Unknown command "${command}". Use run or revert.`);
    process.exit(1);
  }
  loadDotEnv();
  if (command === 'revert' && process.env.ALLOW_MIGRATION_REVERT !== 'true') {
    console.error('migration:revert is disabled. Set ALLOW_MIGRATION_REVERT=true to allow it.');
    process.exit(1);
  }
  let url: string;
  try {
    url = loadDatabaseConfig().databaseUrl;
  } catch (e) {
    console.error((e as Error).message);
    process.exit(1);
  }
  const dataSource = createDataSource(url);
  try {
    await dataSource.initialize();
  } catch {
    // The driver error can contain the connection string, so it is not printed.
    console.error('Could not reach the database. Check DATABASE_URL and that PostgreSQL is running.');
    process.exit(1);
  }
  try {
    if (command === 'run') {
      const done = await dataSource.runMigrations();
      console.log(done.length ? `Applied: ${done.map((m) => m.name).join(', ')}` : 'No migrations to apply.');
    } else {
      await dataSource.undoLastMigration();
      console.log('Reverted the last migration (if any).');
    }
  } catch (e) {
    console.error(`Migration ${command} failed: ${(e as Error).message}`);
    process.exitCode = 1;
  } finally {
    await dataSource.destroy();
  }
}

main(process.argv[2] ?? '').catch(() => {
  console.error('Migration script failed unexpectedly.');
  process.exit(1);
});
