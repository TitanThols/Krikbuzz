import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { DataSource } from 'typeorm';
import { seedAdmin } from '../src/users/admin-seed.js';
import { createTestApp, resetDatabase } from './helpers/test-app.js';

const admin = { email: 'admin@example.com', password: 'first-admin-passphrase', name: 'Umpire' };

describe('Admin seed (contract)', () => {
  let app: INestApplication<App>;
  let db: DataSource;
  const login = (email: string, password: string) =>
    request(app.getHttpServer()).post('/api/auth/login').send({ email, password });
  const countUsers = async () =>
    ((await db.query('SELECT count(*)::int AS n FROM users')) as { n: number }[])[0].n;

  beforeAll(async () => {
    app = await createTestApp();
    db = app.get(DataSource);
  });

  beforeEach(async () => {
    await resetDatabase(app);
  });

  afterAll(async () => {
    await app.close();
  });

  it('creates an admin who can log in and gets role "admin"', async () => {
    const result = await seedAdmin(db, admin);
    expect(result.created).toBe(true);

    const res = await login(admin.email, admin.password).expect(200);
    expect(res.body.user).toMatchObject({ email: admin.email, name: 'Umpire', role: 'admin' });
  });

  it('is idempotent: running twice leaves exactly one admin', async () => {
    await seedAdmin(db, admin);
    const second = await seedAdmin(db, admin);

    expect(second.created).toBe(false);
    expect(await countUsers()).toBe(1);
  });

  it('rotates the password when re-run with a new one', async () => {
    await seedAdmin(db, admin);
    await seedAdmin(db, { ...admin, password: 'second-admin-passphrase' });

    await login(admin.email, admin.password).expect(401);
    await login(admin.email, 'second-admin-passphrase').expect(200);
  });

  it('promotes an existing fan with the same email', async () => {
    await request(app.getHttpServer())
      .post('/api/auth/signup')
      .send({ email: admin.email, password: 'fan-password-1', name: 'Was A Fan' })
      .expect(201);

    const result = await seedAdmin(db, admin);
    expect(result.created).toBe(false);

    const res = await login(admin.email, admin.password).expect(200);
    expect(res.body.user.role).toBe('admin');
    expect(await countUsers()).toBe(1);
  });
});
