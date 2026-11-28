import { DataSource, DataSourceOptions } from 'typeorm';
import { join } from 'node:path';

type PostgresOptions = Extract<DataSourceOptions, { type: 'postgres' }>;

export function dataSourceOptions(url: string): PostgresOptions {
  return {
    type: 'postgres',
    url,
    migrations: [join(__dirname, 'migrations', '*.{js,ts}')],
    connectTimeoutMS: 2000,
  };
}

/** A plain DataSource is not connected until initialize(); DatabaseConnection does that in the background. */
export function createDataSource(url: string): DataSource {
  return new DataSource(dataSourceOptions(url));
}

// Default export for the TypeORM CLI (migration:generate); reads DATABASE_URL.
export default new DataSource(dataSourceOptions(process.env.DATABASE_URL ?? ''));
