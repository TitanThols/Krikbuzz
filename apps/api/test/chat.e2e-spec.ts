import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { DataSource } from 'typeorm';
import { SimulatorService } from '../src/simulator/simulator.service.js';
import { signUpFan } from './helpers/fans.js';
import { createTestApp, resetDatabase } from './helpers/test-app.js';
import { listen, TestFeedClient } from './helpers/ws-client.js';

describe('POST/GET /api/matches/:id/chat (contract)', () => {
  let app: INestApplication<App>;
  let wsBase: string;
  let fan: { token: string; id: string };

  const send = (body: object, token: string | null = fan.token, matchId = 'demo') => {
    const req = request(app.getHttpServer()).post(`/api/matches/${matchId}/chat`);
    if (token) req.set('Authorization', `Bearer ${token}`);
    return req.send(body);
  };

  beforeAll(async () => {
    app = await createTestApp();
    wsBase = await listen(app);
  });

  beforeEach(async () => {
    await resetDatabase(app);
    await app.get(SimulatorService).ensureDemoMatch();
    fan = await signUpFan(app, 'Asha');
  });

  afterAll(async () => {
    await app.close();
  });

  it('requires a token (401)', async () => {
    await send({ text: 'hello' }, null).expect(401);
  });

  it('stores a message and returns it with the sender name (201)', async () => {
    const res = await send({ text: 'What a shot!' }).expect(201);
    expect(res.body.message).toMatchObject({
      type: 'chat',
      matchId: 'demo',
      user: { id: fan.id, name: 'Asha' },
      text: 'What a shot!',
    });
    expect(typeof res.body.message.ts).toBe('number');
    expect(JSON.stringify(res.body)).not.toContain('@'); // no emails
  });

  it.each([
    ['missing text', {}],
    ['a number', { text: 42 }],
    ['only spaces', { text: '   \n\t ' }],
    ['281 characters', { text: 'a'.repeat(281) }],
  ])('rejects %s with 400', async (_, body) => {
    await send(body).expect(400);
  });

  it('accepts exactly 280 characters, and tidies whitespace and control characters into one line', async () => {
    await send({ text: 'b'.repeat(280) }).expect(201);
    const res = await send({ text: '  two\nlines\u0000 and\u200B  gaps  ' }).expect(201);
    expect(res.body.message.text).toBe('two lines and gaps');
  });

  it('stores markup as plain text: the server never interprets it', async () => {
    const res = await send({ text: '<img src=x onerror=alert(1)>' }).expect(201);
    expect(res.body.message.text).toBe('<img src=x onerror=alert(1)>');
  });

  it('returns 404 for an unknown match', async () => {
    await send({ text: 'hi' }, fan.token, 'nope').expect(404);
    await request(app.getHttpServer()).get('/api/matches/nope/chat').expect(404);
  });

  it('serves recent history publicly, oldest first', async () => {
    for (const text of ['one', 'two', 'three']) await send({ text }).expect(201);
    const res = await request(app.getHttpServer()).get('/api/matches/demo/chat').expect(200);
    expect(res.body.messages.map((m: { text: string }) => m.text)).toEqual(['one', 'two', 'three']);
  });

  it('broadcasts a sent message over the WebSocket as type "chat"', async () => {
    const client = await TestFeedClient.open(`${wsBase}/ws?matchId=demo`);
    try {
      const res = await send({ text: 'Live from the stands' }).expect(201);
      await client.waitFor((c) => c.messages.some((m) => m.type === 'chat'));
      const chat = client.messages.find((m) => m.type === 'chat');
      expect(chat).toEqual(res.body.message);
    } finally {
      client.close();
    }
  });

  it('a fan whose account was deleted gets 401', async () => {
    await app.get(DataSource).query('DELETE FROM users WHERE id = $1', [fan.id]);
    await send({ text: 'ghost' }).expect(401);
  });
});
