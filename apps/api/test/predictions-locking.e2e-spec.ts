import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { DataSource } from 'typeorm';
import { Match } from '../src/matches/match.entity.js';
import { applyBall } from '../src/scoring/index.js';
import { generateDemoMatch, initialState, seedForRun } from '../src/simulator/demo-script.js';
import { DEMO_MATCH_ID, SimulatorService } from '../src/simulator/simulator.service.js';
import { signUpFan } from './helpers/fans.js';
import { createTestApp, resetDatabase } from './helpers/test-app.js';

/**
 * The window check must be made under the match row lock, inside the same
 * transaction as the insert. These tests fail if the lock is removed.
 */
describe('prediction locking (D-038)', () => {
  let app: INestApplication<App>;
  let db: DataSource;
  let fan: { token: string; id: string };

  const predict = (body: object, token = fan.token) =>
    request(app.getHttpServer())
      .post('/api/matches/demo/predictions')
      .set('Authorization', `Bearer ${token}`)
      .send(body);

  /** Resolves once some other session is waiting on a row lock. */
  async function waitForLockWaiter(): Promise<void> {
    for (let i = 0; i < 200; i += 1) {
      const rows: unknown[] = await db.query(
        `SELECT 1 FROM pg_stat_activity
         WHERE datname = current_database() AND wait_event_type = 'Lock' AND pid <> pg_backend_pid()`,
      );
      if (rows.length > 0) return;
      await new Promise((r) => setTimeout(r, 10));
    }
    throw new Error('the prediction never waited for the match row lock');
  }

  beforeAll(async () => {
    app = await createTestApp();
    db = app.get(DataSource);
  });

  beforeEach(async () => {
    await resetDatabase(app);
    await app.get(SimulatorService).ensureDemoMatch();
    fan = await signUpFan(app);
  });

  afterAll(async () => {
    await app.close();
  });

  it('a prediction that arrives while the first ball of its over is being bowled gets 409', async () => {
    const script = generateDemoMatch(seedForRun(1));
    const afterFirstBall = applyBall(initialState(script), script.deliveries[0]);

    // Play the simulator: lock the match row and bowl over 0's first ball...
    const bowler = db.createQueryRunner();
    await bowler.connect();
    await bowler.startTransaction();
    try {
      await bowler.manager.findOne(Match, { where: { id: DEMO_MATCH_ID }, lock: { mode: 'pessimistic_write' } });

      // ...while a fan predicts over 0, which still looks open in committed data.
      const pending = predict({ innings: 1, over: 0, bucket: '6-10' }).then((res) => res);
      await waitForLockWaiter();

      await bowler.manager.update(Match, { id: DEMO_MATCH_ID }, { state: afterFirstBall, nextDelivery: 1, lastSeq: 1 });
      await bowler.commitTransaction();

      const res = await pending;
      expect(res.status).toBe(409);
      expect(res.body.message).toBe('Over 0 has already started');
    } finally {
      if (bowler.isTransactionActive) await bowler.rollbackTransaction();
      await bowler.release();
    }
    const stored: unknown[] = await db.query('SELECT 1 FROM predictions');
    expect(stored).toHaveLength(0);
  });

  it('concurrent identical predictions: exactly one 201 and one 409', async () => {
    const body = { innings: 1, over: 3, bucket: '11+' };
    const results = await Promise.all(Array.from({ length: 5 }, () => predict(body)));
    const statuses = results.map((r) => r.status).sort((a, b) => a - b);
    expect(statuses).toEqual([201, 409, 409, 409, 409]);
    const stored: unknown[] = await db.query('SELECT 1 FROM predictions');
    expect(stored).toHaveLength(1);
  });

  it('predictions racing real simulator balls never fail or deadlock', async () => {
    const simulator = app.get(SimulatorService);
    const fans = await Promise.all(Array.from({ length: 6 }, (_, i) => signUpFan(app, `Racer ${i}`)));
    const statuses: number[] = [];
    // Every fan keeps predicting over 1 while the simulator bowls over 0 and
    // the start of over 1: both sides take the same row lock.
    const bowling = (async () => {
      for (let i = 0; i < 9; i += 1) await simulator.bowlNext();
    })();
    await Promise.all([
      bowling,
      ...fans.map(async (f) => {
        for (let i = 0; i < 4; i += 1) {
          statuses.push((await predict({ innings: 1, over: 1, bucket: '0-5' }, f.token)).status);
        }
      }),
    ]);
    expect(statuses.filter((s) => s !== 201 && s !== 409)).toEqual([]);
    const perFan: { n: string }[] = await db.query(
      'SELECT count(*) AS n FROM predictions GROUP BY user_id HAVING count(*) > 1',
    );
    expect(perFan).toHaveLength(0);
    // Over 1 has started now, so the window is shut for everyone.
    await predict({ innings: 1, over: 1, bucket: '0-5' }).expect(409);
  });
});
