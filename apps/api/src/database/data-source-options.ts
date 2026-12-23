import type { DataSourceOptions } from 'typeorm';
import { User } from '../users/user.entity.js';

/**
 * One definition of the database connection, shared by the Nest app and the
 * TypeORM CLI, so migrations always run against the same entity list.
 *
 * Entities are listed as classes rather than file globs: globs depend on
 * whether code runs from src/ or dist/ and are fragile with ES modules.
 */
export function buildDataSourceOptions(url: string): DataSourceOptions {
  return {
    type: 'postgres',
    url,
    entities: [User],
    migrations: [],
    // Never let TypeORM alter the schema on its own: every change is a reviewed migration.
    synchronize: false,
    migrationsRun: false,
  };
}
