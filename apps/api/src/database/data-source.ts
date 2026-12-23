/**
 * Entry point for the TypeORM CLI (migration:run / revert / generate --check).
 * The CLI loads the compiled file: `typeorm <command> -d dist/database/data-source.js`.
 */
import 'reflect-metadata';
import { existsSync } from 'node:fs';
import { DataSource } from 'typeorm';
import { buildDataSourceOptions } from './data-source-options.js';

// Local dev: read .env files. Variables already set in the environment
// (CI, Render) take precedence over the file.
for (const file of ['.env', '../../.env']) {
  if (existsSync(file)) process.loadEnvFile(file);
}

const url = process.env.DATABASE_URL;
if (!url) {
  throw new Error('DATABASE_URL is not set: cannot run migrations');
}

export default new DataSource(buildDataSourceOptions(url));
