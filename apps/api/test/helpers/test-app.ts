import type { INestApplication, Type } from '@nestjs/common';
import { Test, type TestingModuleBuilder } from '@nestjs/testing';
import type { App } from 'supertest/types.js';
import { DataSource } from 'typeorm';
import { AppModule } from '../../src/app.module.js';
import { configureApp } from '../../src/app.setup.js';
import { CommentaryService } from '../../src/commentary/commentary.service.js';

/**
 * Boots the real AppModule with the production HTTP setup (prefix, validation,
 * global guards). `extraControllers` lets a test mount probe routes;
 * `overrides` can replace providers (e.g. a fake moderation backend).
 */
export async function createTestApp(
  extraControllers: Type<unknown>[] = [],
  beforeInit?: (app: INestApplication<App>) => void,
  overrides: (builder: TestingModuleBuilder) => TestingModuleBuilder = (b) => b,
): Promise<INestApplication<App>> {
  const moduleRef = await overrides(
    Test.createTestingModule({
      imports: [AppModule],
      controllers: extraControllers,
    }),
  ).compile();
  const app = moduleRef.createNestApplication<INestApplication<App>>();
  configureApp(app);
  beforeInit?.(app); // e.g. middleware that must be registered before the routes
  await app.init();
  return app;
}

/** Empties every entity table, so each test starts from a clean database. */
export async function resetDatabase(app: INestApplication): Promise<void> {
  // Let background commentary finish first: its insert racing the TRUNCATE can deadlock.
  await app.get(CommentaryService).idle();
  const dataSource = app.get(DataSource);
  const tables = dataSource.entityMetadatas.map((m) => `"${m.tableName}"`).join(', ');
  await dataSource.query(`TRUNCATE TABLE ${tables} RESTART IDENTITY CASCADE`);
}
