import { createDataSource, seed } from '@whitebank/base';
import { loadDatabaseConfig } from '@whitebank/core';
import { loadDotEnv } from './env';

/** Seeds the synthetic data: each named seeder runs once (see the seeders table). Run the migrations first. */
async function main(): Promise<void> {
  loadDotEnv();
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
    const ran = await seed(dataSource);
    console.log(ran.length ? `Seeded: ${ran.join(', ')}.` : 'No seeders to run.');
  } finally {
    await dataSource.destroy();
  }
}

main().catch(() => {
  console.error('Seed failed unexpectedly.');
  process.exit(1);
});