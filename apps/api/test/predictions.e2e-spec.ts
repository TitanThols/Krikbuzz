import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { DataSource } from 'typeorm';
import type { BallMessage } from '../src/matches/ball-message.js';
import { Match } from '../src/matches/match.entity.js';
import { applyBall } from '../src/scoring/index.js';
import { generateDemoMatch, initialState, seedForRun } from '../src/simulator/demo-script.js';
import { DEMO_MATCH_ID, SimulatorService } from '../src/simulator/simulator.service.js';
import { signUpFan } from './helpers/fans.js';
import { createTestApp, resetDatabase } from './helpers/test-app.js';

describe('POST /api/matches/:id/predictions (contract)', () => {
  let app: INestApplication<App>;
  let simulator: SimulatorService;
  let fan: { token: string; id: string };

  const predict = (body: object, token: string | undefined = fan.token, matchId = 'demo') => {
    const req = request(app.getHttpServer()).post(`/api/matches/${matchId}/predictions`);
    if (token) req.set('Authorization', `Bearer ${token}`);
    return req.send(body);
  };
  /** Bowls until the current over is complete; returns the over's balls. */
  const bowlOver = async () => {
    const balls: BallMessage[] = [];
    do balls.push(await simulator.bowlNext());
    while (!balls[balls.length - 1].overComplete);
    return balls;
  };

  beforeAll(async () => {
    app = await createTestApp();
    simulator = app.get(SimulatorService);
  });

  beforeEach(async () => {
    await resetDatabase(app);
    await simulator.ensureDemoMatch();
    fan = await signUpFan(app);
  });

  afterAll(async () => {
    await app.close();
  });

  it('requires a token (401)', async () => {
    await predict({ innings: 1, over: 0, bucket: '6-10' }, '').expect(401);
  });

  it('accepts a prediction for an over that has not started (201)', async () => {
    const res = await predict({ innings: 1, over: 0, bucket: '6-10' }).expect(201);
    expect(res.body.prediction).toMatchObject({
      matchId: 'demo',
      run: 1,
      innings: 1,
      over: 0,
      bucket: '6-10',
      status: 'pending',
      points: null,
    });
  });

  it.each([
    ['an unknown bucket', { innings: 1, over: 0, bucket: '5-10' }],
    ['over 20', { innings: 1, over: 20, bucket: '0-5' }],
    ['a negative over', { innings: 1, over: -1, bucket: '0-5' }],
    ['innings 3', { innings: 3, over: 0, bucket: '0-5' }],
    ['a string over', { innings: 1, over: '0', bucket: '0-5' }],
    ['a fractional over', { innings: 1, over: 1.5, bucket: '0-5' }],
    ['a missing bucket', { innings: 1, over: 0 }],
  ])('rejects %s with 400', async (_, body) => {
    await predict(body).expect(400);
  });

  it('returns 409 for a second prediction of the same over', async () => {
    await predict({ innings: 1, over: 0, bucket: '0-5' }).expect(201);
    const res = await predict({ innings: 1, over: 0, bucket: '11+' }).expect(409);
    expect(res.body.message).toBe('You have already predicted this over');
  });

  it('lets two fans predict the same over', async () => {
    const other = await signUpFan(app, 'Ravi Fan');
    await predict({ innings: 1, over: 0, bucket: '0-5' }).expect(201);
    await predict({ innings: 1, over: 0, bucket: '0-5' }, other.token).expect(201);
  });

  it('returns 409 once the over has started (its first ball is bowled)', async () => {
    await simulator.bowlNext();
    const res = await predict({ innings: 1, over: 0, bucket: '0-5' }).expect(409);
    expect(res.body.message).toBe('Over 0 has already started');
    await predict({ innings: 1, over: 1, bucket: '0-5' }).expect(201);
  });

  it('returns 409 for a finished over, and accepts the next one between overs', async () => {
    await bowlOver();
    await predict({ innings: 1, over: 0, bucket: '0-5' }).expect(409);
    await predict({ innings: 1, over: 1, bucket: '0-5' }).expect(201);
  });

  it('returns 409 for the other innings', async () => {
    const res = await predict({ innings: 2, over: 0, bucket: '0-5' }).expect(409);
    expect(res.body.message).toBe('Predictions are open only for the current innings');
  });

  it('after a run ends, a prediction goes to innings 1 of the next run', async () => {
    const script = generateDemoMatch(seedForRun(1));
    const finished = script.deliveries.reduce(applyBall, initialState(script));
    await app.get(DataSource).getRepository(Match).update(
      { id: DEMO_MATCH_ID },
      { state: finished, nextDelivery: script.deliveries.length },
    );
    const res = await predict({ innings: 1, over: 0, bucket: '6-10' }).expect(201);
    expect(res.body.prediction.run).toBe(2);
  });

  it('returns 404 for an unknown match', async () => {
    await predict({ innings: 1, over: 0, bucket: '0-5' }, fan.token, 'nope').expect(404);
  });

  it('lists the caller’s own predictions', async () => {
    await predict({ innings: 1, over: 0, bucket: '0-5' }).expect(201);
    await predict({ innings: 1, over: 1, bucket: '11+' }).expect(201);
    const res = await request(app.getHttpServer())
      .get('/api/matches/demo/predictions/me')
      .set('Authorization', `Bearer ${fan.token}`)
      .expect(200);
    expect(res.body.predictions.map((p: { over: number }) => p.over).sort()).toEqual([0, 1]);
  });
});
