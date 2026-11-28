import { createDataSource } from '@whitebank/base';
import { loadConfig } from '@whitebank/core';
import { loadDotEnv } from './env';

/** migration:run and migration:revert. (migration:generate uses the TypeORM CLI directly.) */
async function main(command: string): Promise<void> {
  loadDotEnv();
  let url: string;
  try {
    url = loadConfig().databaseUrl;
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
    } else if (command === 'revert') {
      await dataSource.undoLastMigration();
      console.log('Reverted the last migration (if any).');
    } else {
      console.error(`Unknown command "${command}". Use run or revert.`);
      process.exitCode = 1;
    }
  } finally {
    await dataSource.destroy();
  }
}

void main(process.argv[2] ?? '');
