import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { DataSource } from 'typeorm';
import { SimulatorService } from '../src/simulator/simulator.service.js';
import { seedAdmin } from '../src/users/admin-seed.js';
import { createTestApp, resetDatabase } from './helpers/test-app.js';

const admin = { email: 'admin@example.com', password: 'admin-passphrase-123', name: 'Umpire' };
const fan = { email: 'fan@example.com', password: 'correct-horse-9', name: 'Asha Fan' };

describe('POST /api/matches/:id/simulate (contract)', () => {
  let app: INestApplication<App>;
  let adminToken: string;
  let fanToken: string;
  const simulate = (token: string | undefined, body?: object, id = 'demo') => {
    const req = request(app.getHttpServer()).post(`/api/matches/${id}/simulate`);
    if (token) req.set('Authorization', `Bearer ${token}`);
    return body ? req.send(body) : req;
  };

  beforeAll(async () => {
    app = await createTestApp();
  });

  beforeEach(async () => {
    await resetDatabase(app);
    await app.get(SimulatorService).ensureDemoMatch();
    await seedAdmin(app.get(DataSource), admin);
    const server = app.getHttpServer();
    adminToken = (await request(server).post('/api/auth/login').send(admin)).body.token;
    fanToken = (await request(server).post('/api/auth/signup').send(fan)).body.token;
  });

  afterAll(async () => {
    await app.close();
  });

  it('returns 401 without a token', async () => {
    await simulate(undefined).expect(401);
  });

  it('returns 403 for a fan', async () => {
    await simulate(fanToken).expect(403);
  });

  it('lets an admin bowl the next ball immediately (no body)', async () => {
    const res = await simulate(adminToken).expect(200);
    expect(res.body.ball).toMatchObject({ type: 'ball', matchId: 'demo', seq: 1 });
    const balls = await request(app.getHttpServer()).get('/api/matches/demo/balls?since=0').expect(200);
    expect(balls.body.balls).toEqual([res.body.ball]);
  });

  it('accepts an explicit {"action":"ball"}', async () => {
    await simulate(adminToken, { action: 'ball' }).expect(200);
    const res = await simulate(adminToken, { action: 'ball' }).expect(200);
    expect(res.body.ball.seq).toBe(2);
  });

  it('starts a new run without resetting seq', async () => {
    await simulate(adminToken).expect(200);
    expect((await simulate(adminToken, { action: 'new-run' }).expect(200)).body).toEqual({ run: 2 });
    const res = await simulate(adminToken).expect(200);
    expect(res.body.ball).toMatchObject({ seq: 2, run: 2, innings: 1, over: 0 });
  });

  it('rejects an unknown action with 400', async () => {
    await simulate(adminToken, { action: 'pause' }).expect(400);
  });

  it('returns 404 for a match that cannot be simulated', async () => {
    await simulate(adminToken, undefined, 'nope').expect(404);
  });
});
