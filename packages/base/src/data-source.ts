import { DataSource, DataSourceOptions } from 'typeorm';
import { join } from 'node:path';
import { ALL_ENTITIES } from './entities';

type PostgresOptions = Extract<DataSourceOptions, { type: 'postgres' }>;

// Compiled output also holds .d.ts files, which a '*.{js,ts}' glob would try to load as migrations.
const MIGRATION_GLOB = __filename.endsWith('.ts') ? '*.ts' : '*.js';

export function dataSourceOptions(url: string): PostgresOptions {
  return {
    type: 'postgres',
    url,
    entities: ALL_ENTITIES,
    migrations: [join(__dirname, 'migrations', MIGRATION_GLOB)],
    connectTimeoutMS: 2000,
  };
}

/** A plain DataSource is not connected until initialize(); DatabaseConnection does that in the background. */
export function createDataSource(url: string): DataSource {
  return new DataSource(dataSourceOptions(url));
}

// Default export for the TypeORM CLI (migration:generate); reads DATABASE_URL.
export default new DataSource(dataSourceOptions(process.env.DATABASE_URL ?? ''));
