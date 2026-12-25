import type { INestApplication, Type } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { App } from 'supertest/types.js';
import { DataSource } from 'typeorm';
import { AppModule } from '../../src/app.module.js';
import { configureApp } from '../../src/app.setup.js';

/**
 * Boots the real AppModule with the production HTTP setup (prefix, validation,
 * global guards). `extraControllers` lets a test mount probe routes.
 */
export async function createTestApp(
  extraControllers: Type<unknown>[] = [],
  beforeInit?: (app: INestApplication<App>) => void,
): Promise<INestApplication<App>> {
  const moduleRef = await Test.createTestingModule({
    imports: [AppModule],
    controllers: extraControllers,
  }).compile();
  const app = moduleRef.createNestApplication<INestApplication<App>>();
  configureApp(app);
  beforeInit?.(app); // e.g. middleware that must be registered before the routes
  await app.init();
  return app;
}

/** Empties every entity table, so each test starts from a clean database. */
export async function resetDatabase(app: INestApplication): Promise<void> {
  const dataSource = app.get(DataSource);
  const tables = dataSource.entityMetadatas.map((m) => `"${m.tableName}"`).join(', ');
  await dataSource.query(`TRUNCATE TABLE ${tables} RESTART IDENTITY CASCADE`);
}
