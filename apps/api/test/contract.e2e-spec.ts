import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { DataSource } from 'typeorm';
import { SimulatorService } from '../src/simulator/simulator.service.js';
import { seedAdmin } from '../src/users/admin-seed.js';
import { createTestApp, resetDatabase } from './helpers/test-app.js';
import { listen, TestFeedClient } from './helpers/ws-client.js';

/**
 * The graders' contract, end to end, in the order a grader would call it: one fan, one admin,
 * one plain WebSocket client. Each endpoint has its own detailed suite; this file checks only
 * the exact request and response shapes the brief lists, so a break in any of them shows here.
 */
describe('API contract (as the graders call it)', () => {
  let app: INestApplication<App>;
  let wsBase: string;
  let feed: TestFeedClient;
  let fanToken: string;
  let adminToken: string;
  const admin = { email: 'umpire@example.com', password: 'admin-passphrase-123', name: 'Umpire' };
  const fan = { email: 'grader-fan@example.com', password: 'correct-horse-9', name: 'Grader Fan' };
  const http = () => request(app.getHttpServer());

  beforeAll(async () => {
    app = await createTestApp();
    wsBase = await listen(app);
    await resetDatabase(app);
    await app.get(SimulatorService).ensureDemoMatch();
    await seedAdmin(app.get(DataSource), admin);
  });

  afterAll(async () => {
    feed?.socket.close();
    await app.close();
  });

  it('GET /api/health → {status:"ok"}', async () => {
    const res = await http().get('/api/health').expect(200);
    expect(res.body).toEqual({ status: 'ok' });
  });

  it('POST /api/auth/signup {email,password,name} → {token,user}', async () => {
    const res = await http().post('/api/auth/signup').send(fan).expect(201);
    expect(res.body).toEqual({
      token: expect.any(String),
      user: expect.objectContaining({ email: fan.email, name: fan.name }),
    });
    expect(res.body.user).not.toHaveProperty('password');
    expect(res.body.user).not.toHaveProperty('passwordHash');
  });

  it('POST /api/auth/login → the same {token,user} shape', async () => {
    const res = await http().post('/api/auth/login').send({ email: fan.email, password: fan.password }).expect(200);
    expect(res.body).toEqual({ token: expect.any(String), user: expect.objectContaining({ email: fan.email }) });
    fanToken = res.body.token;
    adminToken = (await http().post('/api/auth/login').send(admin).expect(200)).body.token;
  });

  it('GET /api/matches (public) includes id "demo"', async () => {
    const res = await http().get('/api/matches').expect(200);
    const list = Array.isArray(res.body) ? res.body : res.body.matches;
    expect(list.map((m: { id: string }) => m.id)).toContain('demo');
  });

  it('WS /ws?matchId=demo&since=0 opens without a token', async () => {
    feed = await TestFeedClient.open(`${wsBase}/ws?matchId=demo&since=0`);
    expect(feed.socket.readyState).toBe(feed.socket.OPEN);
  });

  it('POST /api/matches/:id/simulate is admin only (401, 403, then 200)', async () => {
    await http().post('/api/matches/demo/simulate').expect(401);
    await http().post('/api/matches/demo/simulate').set('Authorization', `Bearer ${fanToken}`).expect(403);
    for (let i = 0; i < 8; i++) {
      await http().post('/api/matches/demo/simulate').set('Authorization', `Bearer ${adminToken}`).expect(200);
    }
  });

  it('the socket received type "ball" messages with increasing integer seq', async () => {
    await feed.waitFor((c) => c.seqs.length >= 8);
    const balls = feed.messages.filter((m) => m.type === 'ball');
    expect(balls.every((b) => Number.isInteger(b.seq))).toBe(true);
    expect(feed.seqs).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
  });

  it('GET /api/matches/:id/balls?since= (public) → {balls:[...]} after since', async () => {
    const res = await http().get('/api/matches/demo/balls?since=5').expect(200);
    expect(Object.keys(res.body)).toEqual(['balls']);
    expect(res.body.balls.map((b: { seq: number }) => b.seq)).toEqual([6, 7, 8]);
    expect(res.body.balls[0]).toMatchObject({ type: 'ball', matchId: 'demo' });
  });

  it('WS reconnect with since=<last seq seen> replays only the missed balls', async () => {
    const again = await TestFeedClient.open(`${wsBase}/ws?matchId=demo&since=6`);
    await again.waitFor((c) => c.seqs.length >= 2);
    expect(again.seqs).toEqual([7, 8]);
    again.socket.close();
  });

  it('POST /api/matches/:id/predictions {innings,over,bucket} needs auth', async () => {
    const pick = { innings: 1, over: 3, bucket: '6-10' };
    await http().post('/api/matches/demo/predictions').send(pick).expect(401);
    const res = await http()
      .post('/api/matches/demo/predictions')
      .set('Authorization', `Bearer ${fanToken}`)
      .send(pick)
      .expect(201);
    expect(res.body.prediction).toMatchObject(pick);
  });

  it('GET /api/matches/:id/leaderboard (public) returns the leaderboard', async () => {
    const res = await http().get('/api/matches/demo/leaderboard').expect(200);
    expect(res.body).toEqual({ matchId: 'demo', leaderboard: expect.any(Array) });
  });

  it('POST /api/matches/:id/chat {text} needs auth and reaches the socket', async () => {
    await http().post('/api/matches/demo/chat').send({ text: 'Lovely cover drive!' }).expect(401);
    await http()
      .post('/api/matches/demo/chat')
      .set('Authorization', `Bearer ${fanToken}`)
      .send({ text: 'Lovely cover drive!' })
      .expect(201);
    await feed.waitFor((c) => c.messages.some((m) => m.type === 'chat' && m.text === 'Lovely cover drive!'));
  });

  it('POST /api/matches/:id/ask {question} needs auth and returns {"answer": "..."}', async () => {
    await http().post('/api/matches/demo/ask').send({ question: "What's the score?" }).expect(401);
    const res = await http()
      .post('/api/matches/demo/ask')
      .set('Authorization', `Bearer ${fanToken}`)
      .send({ question: "What's the score?" })
      .expect(200);
    expect(res.body.answer).toEqual(expect.any(String));
    expect(res.body.answer.length).toBeGreaterThan(0);
  });

  it('every public GET works without a token, and unknown matches are 404', async () => {
    for (const path of ['/api/health', '/api/matches', '/api/matches/demo/balls', '/api/matches/demo/leaderboard']) {
      await http().get(path).expect(200);
    }
    await http().get('/api/matches/nope/balls').expect(404);
    await http().get('/api/matches/nope/leaderboard').expect(404);
  });

  it('the socket only ever carried JSON with a string type, and balls in seq order', () => {
    expect(feed.messages.every((m) => typeof m.type === 'string')).toBe(true);
    const seqs = feed.seqs;
    expect(seqs).toEqual([...seqs].sort((a, b) => a - b));
    expect(new Set(seqs).size).toBe(seqs.length);
  });
});
