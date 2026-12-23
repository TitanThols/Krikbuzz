import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { createTestApp } from './helpers/test-app.js';

describe('GET /api/health (contract)', () => {
  let app: INestApplication<App>;

  beforeAll(async () => {
    app = await createTestApp();
  });

  afterAll(async () => {
    await app.close();
  });

  it('returns 200 with exactly { "status": "ok" }', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/health')
      .expect(200)
      .expect('Content-Type', /application\/json/);

    expect(res.body).toEqual({ status: 'ok' });
  });

  it('is only served under the /api prefix', async () => {
    await request(app.getHttpServer()).get('/health').expect(404);
  });
});
