import type { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { DataSource } from 'typeorm';
import { ModerationService } from '../src/chat/moderation/moderation.service.js';
import type { EnvironmentVariables } from '../src/config/env.validation.js';
import { SimulatorService } from '../src/simulator/simulator.service.js';
import { signUpFan } from './helpers/fans.js';
import { createTestApp, resetDatabase } from './helpers/test-app.js';
import { listen, TestFeedClient } from './helpers/ws-client.js';

/** A stand-in for OpenAI: flags anything containing "worthless" as harassment. */
const fakeOpenAi = vi.fn(async (_url: string, init: RequestInit) => {
  const { input } = JSON.parse(init.body as string) as { input: string };
  return new Response(
    JSON.stringify({ results: [{ flagged: input.includes('worthless'), categories: { harassment: input.includes('worthless') } }] }),
    { status: 200 },
  );
});

describe('chat moderation and rate limiting (contract)', () => {
  let app: INestApplication<App>;
  let wsBase: string;
  let fan: { token: string; id: string };

  const send = (text: string, token = fan.token) =>
    request(app.getHttpServer())
      .post('/api/matches/demo/chat')
      .set('Authorization', `Bearer ${token}`)
      .send({ text });
  const stored = async () => ((await app.get(DataSource).query('SELECT text FROM chat_messages')) as unknown[]).length;

  beforeAll(async () => {
    app = await createTestApp([], undefined, (builder) =>
      builder.overrideProvider(ModerationService).useFactory({
        factory: (config: ConfigService<EnvironmentVariables, true>) =>
          new ModerationService(
            { get: (k: string) => (k === 'OPENAI_API_KEY' ? 'sk-fake' : config.get('MODERATION_TIMEOUT_MS')) } as never,
            fakeOpenAi,
          ),
        inject: [ConfigService],
      }),
    );
    wsBase = await listen(app);
  });

  beforeEach(async () => {
    await resetDatabase(app);
    await app.get(SimulatorService).ensureDemoMatch();
    fan = await signUpFan(app, 'Asha');
    fakeOpenAi.mockClear();
  });

  afterAll(async () => {
    await app.close();
  });

  it('"what a killer ball" passes', async () => {
    await send('what a killer ball').expect(201);
  });

  it('blocks abuse with 422 before storing or broadcasting it', async () => {
    const client = await TestFeedClient.open(`${wsBase}/ws?matchId=demo`);
    try {
      for (const text of ['f*ck you umpire', 'chutiya', 'मादरचोद', 'you are worthless']) {
        const res = await send(text).expect(422);
        expect(res.body.message).toMatch(/blocked by moderation/);
      }
      await send('clean message').expect(201);
      await client.waitFor((c) => c.messages.some((m) => m.type === 'chat'));
      expect(client.messages.filter((m) => m.type === 'chat').map((m) => m.text)).toEqual(['clean message']);
      expect(await stored()).toBe(1);
    } finally {
      client.close();
    }
  });

  it('the local blocklist decides first: OpenAI is only asked about messages it lets through', async () => {
    await send('bhenchod').expect(422);
    expect(fakeOpenAi).not.toHaveBeenCalled();
    await send('you are worthless').expect(422);
    expect(fakeOpenAi).toHaveBeenCalledTimes(1);
  });

  it('5 messages per 10 s: the 6th gets 429 with Retry-After', async () => {
    for (let i = 1; i <= 5; i += 1) await send(`message ${i}`).expect(201);
    const res = await send('message 6').expect(429);
    expect(Number(res.headers['retry-after'])).toBeGreaterThanOrEqual(1);
    expect(Number(res.headers['retry-after'])).toBeLessThanOrEqual(10);
    expect(res.body.retryAfterSeconds).toBe(Number(res.headers['retry-after']));
    expect(await stored()).toBe(5);
  });

  it('checks the rate limit before moderation: no moderation request is spent on the 6th', async () => {
    for (let i = 1; i <= 5; i += 1) await send(`message ${i}`).expect(201);
    fakeOpenAi.mockClear();
    await send('you are worthless').expect(429); // abusive, but refused for rate first
    expect(fakeOpenAi).not.toHaveBeenCalled();
  });

  it('blocked messages count towards the limit (spamming abuse is still spamming)', async () => {
    for (let i = 0; i < 5; i += 1) await send('chutiya').expect(422);
    await send('now a nice one').expect(429);
  });

  it('limits each fan separately', async () => {
    const other = await signUpFan(app, 'Ravi');
    for (let i = 1; i <= 5; i += 1) await send(`message ${i}`).expect(201);
    await send('mine', other.token).expect(201);
  });

  it('concurrent bursts still allow exactly 5', async () => {
    const results = await Promise.all(Array.from({ length: 8 }, (_, i) => send(`burst ${i}`)));
    const statuses = results.map((r) => r.status).sort((a, b) => a - b);
    expect(statuses).toEqual([201, 201, 201, 201, 201, 429, 429, 429]);
  });

  it('falls back to the local result when OpenAI fails', async () => {
    fakeOpenAi.mockRejectedValueOnce(new TypeError('fetch failed'));
    await send('lovely cover drive').expect(201);
    fakeOpenAi.mockRejectedValueOnce(new TypeError('fetch failed'));
    await send('gandu').expect(422); // the local list still works
  });
});
