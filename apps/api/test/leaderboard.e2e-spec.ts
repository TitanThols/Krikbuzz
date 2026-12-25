import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { DataSource } from 'typeorm';
import type { BallMessage } from '../src/matches/ball-message.js';
import { LeaderboardService } from '../src/predictions/leaderboard.service.js';
import { Prediction } from '../src/predictions/prediction.entity.js';
import { DEMO_MATCH_ID, SimulatorService } from '../src/simulator/simulator.service.js';
import { signUpFan } from './helpers/fans.js';
import { createTestApp, resetDatabase } from './helpers/test-app.js';
import { listen, TestFeedClient } from './helpers/ws-client.js';

describe('GET /api/matches/:id/leaderboard and pushes (contract)', () => {
  let app: INestApplication<App>;
  let db: DataSource;
  let simulator: SimulatorService;
  let wsBase: string;

  const scored = (userId: string, runNumber: number, over: number, points: number) =>
    db.getRepository(Prediction).save({
      userId,
      matchId: DEMO_MATCH_ID,
      runNumber,
      innings: 1,
      over,
      bucket: '0-5' as const,
      status: 'scored' as const,
      points,
      overRuns: 4,
    });
  const board = () => request(app.getHttpServer()).get('/api/matches/demo/leaderboard').expect(200);

  beforeAll(async () => {
    app = await createTestApp();
    db = app.get(DataSource);
    simulator = app.get(SimulatorService);
    wsBase = await listen(app);
  });

  beforeEach(async () => {
    await resetDatabase(app);
    await simulator.ensureDemoMatch();
  });

  afterAll(async () => {
    await app.close();
  });

  it('is public and empty before anything is scored', async () => {
    const res = await board();
    expect(res.body).toEqual({ matchId: 'demo', leaderboard: [] });
  });

  it('returns 404 for an unknown match', async () => {
    await request(app.getHttpServer()).get('/api/matches/nope/leaderboard').expect(404);
  });

  it('ranks fans by points summed across demo runs, ties sharing a rank, with no emails', async () => {
    const [asha, ravi, meera] = await Promise.all(['Asha', 'Ravi', 'Meera'].map((n) => signUpFan(app, n)));
    await scored(asha.id, 1, 0, 10);
    await scored(asha.id, 2, 0, 3); // a later loop: points accumulate
    await scored(ravi.id, 1, 0, 10);
    await scored(ravi.id, 1, 1, 3);
    await scored(meera.id, 1, 0, 0);
    // Pending and void predictions don't count.
    await db.getRepository(Prediction).save({ userId: meera.id, matchId: 'demo', runNumber: 1, innings: 1, over: 5, bucket: '0-5' });

    const { leaderboard } = (await board()).body;
    expect(leaderboard).toEqual([
      { rank: 1, userId: asha.id, name: 'Asha', points: 13, predictions: 2, correct: 1 },
      { rank: 1, userId: ravi.id, name: 'Ravi', points: 13, predictions: 2, correct: 1 },
      { rank: 3, userId: meera.id, name: 'Meera', points: 0, predictions: 1, correct: 0 },
    ]);
    expect(JSON.stringify(leaderboard)).not.toContain('@');
  });

  it('keeps points through a new demo run (they live in Postgres)', async () => {
    const fan = await signUpFan(app, 'Loyal');
    await scored(fan.id, 1, 0, 10);
    await simulator.startNewRun();
    await simulator.bowlNext();
    expect((await board()).body.leaderboard[0]).toMatchObject({ name: 'Loyal', points: 10 });
  });

  it('pushes the new leaderboard over the WebSocket when an over ends', async () => {
    const fan = await signUpFan(app, 'Pusher');
    await request(app.getHttpServer())
      .post('/api/matches/demo/predictions')
      .set('Authorization', `Bearer ${fan.token}`)
      .send({ innings: 1, over: 0, bucket: '6-10' })
      .expect(201);
    const client = await TestFeedClient.open(`${wsBase}/ws?matchId=demo`);
    try {
      const balls: BallMessage[] = [];
      do balls.push(await simulator.bowlNext());
      while (!balls[balls.length - 1].overComplete);
      await app.get(LeaderboardService).idle();

      await client.waitFor((c) => c.messages.some((m) => m.type === 'leaderboard'));
      const pushes = client.messages.filter((m) => m.type === 'leaderboard');
      expect(pushes).toHaveLength(1); // only the over's last ball triggers a push
      expect(pushes[0]).toMatchObject({
        type: 'leaderboard',
        matchId: 'demo',
        afterSeq: balls[balls.length - 1].seq,
        leaderboard: [{ rank: 1, name: 'Pusher', predictions: 1 }],
      });
      // The push follows the ball that caused it.
      const lastBallIndex = client.messages.findIndex((m) => m.seq === balls[balls.length - 1].seq);
      expect(client.messages.indexOf(pushes[0])).toBeGreaterThan(lastBallIndex);
    } finally {
      client.close();
    }
  });
});
