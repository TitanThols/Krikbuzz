import 'reflect-metadata';
import { DataSource } from 'typeorm';
import { buildDataSourceOptions } from '../src/database/data-source-options.js';
import { TEST_DATABASE_URL } from './test-db.js';

/**
 * Runs once before all contract tests: wipe the test database and rebuild it
 * from the migrations. Tests therefore always run against exactly the schema
 * production gets, and a broken migration fails the suite.
 */
export default async function setup(): Promise<void> {
  const dataSource = new DataSource(buildDataSourceOptions(TEST_DATABASE_URL));
  await dataSource.initialize();
  try {
    await dataSource.dropDatabase(); // drops every table in the schema, not the database itself
    await dataSource.runMigrations();
  } finally {
    await dataSource.destroy();
  }
}
