import type { INestApplication } from '@nestjs/common';
import type { App } from 'supertest/types.js';
import { DataSource } from 'typeorm';
import type { BallMessage } from '../src/matches/ball-message.js';
import { Prediction } from '../src/predictions/prediction.entity.js';
import { settlePredictions } from '../src/predictions/settle-predictions.js';
import { DEMO_MATCH_ID, SimulatorService } from '../src/simulator/simulator.service.js';
import { signUpFan } from './helpers/fans.js';
import { createTestApp, resetDatabase } from './helpers/test-app.js';

describe('settling predictions (points)', () => {
  let app: INestApplication<App>;
  let db: DataSource;
  let simulator: SimulatorService;

  const insert = (userId: string, fields: Partial<Prediction>) =>
    db.getRepository(Prediction).save({
      userId,
      matchId: DEMO_MATCH_ID,
      runNumber: 1,
      innings: 1,
      over: 0,
      bucket: '0-5' as const,
      ...fields,
    });
  const byId = (id: string) => db.getRepository(Prediction).findOneByOrFail({ id });
  const bowlUntil = async (done: (b: BallMessage) => boolean) => {
    const balls: BallMessage[] = [];
    do balls.push(await simulator.bowlNext());
    while (!done(balls[balls.length - 1]));
    return balls;
  };

  beforeAll(async () => {
    app = await createTestApp();
    db = app.get(DataSource);
    simulator = app.get(SimulatorService);
  });

  beforeEach(async () => {
    await resetDatabase(app);
    await simulator.ensureDemoMatch();
  });

  afterAll(async () => {
    await app.close();
  });

  it('scores an over when its last ball is bowled: 10 / 3 / 0 on runs including extras', async () => {
    const fans = await Promise.all(['A', 'B', 'C'].map((n) => signUpFan(app, n)));
    const preds = await Promise.all(
      (['0-5', '6-10', '11+'] as const).map((bucket, i) => insert(fans[i].id, { bucket })),
    );

    const over = await bowlUntil((b) => b.overComplete);
    const runs = over.reduce((sum, b) => sum + b.runs, 0); // b.runs includes extras
    const bucketIndex = runs <= 5 ? 0 : runs <= 10 ? 1 : 2;
    const expected = [0, 1, 2].map((i) => [10, 3, 0][Math.abs(i - bucketIndex)]);

    const settled = await Promise.all(preds.map((p) => byId(p.id)));
    expect(settled.map((p) => p.status)).toEqual(['scored', 'scored', 'scored']);
    expect(settled.map((p) => p.overRuns)).toEqual([runs, runs, runs]);
    expect(settled.map((p) => p.points)).toEqual(expected);
  });

  it('does not score an over before it ends', async () => {
    const fan = await signUpFan(app);
    const p = await insert(fan.id, {});
    await simulator.bowlNext();
    expect((await byId(p.id)).status).toBe('pending');
  });

  it('is idempotent: settling the same over again awards nothing twice', async () => {
    const fan = await signUpFan(app);
    const p = await insert(fan.id, {});
    const over = await bowlUntil((b) => b.overComplete);
    const first = await byId(p.id);

    const again = await db.transaction((m) => settlePredictions(m, over[over.length - 1]));
    expect(again).toEqual({ scored: 0, voided: 0 });
    const second = await byId(p.id);
    expect(second.points).toBe(first.points);
    expect(second.settledAt).toEqual(first.settledAt);
  });

  it('an innings ending mid-over scores that over on its actual runs and voids later overs', async () => {
    const fan = await signUpFan(app);
    const current = await insert(fan.id, { over: 0, bucket: '11+' });
    const later = await insert(fan.id, { over: 1 });
    const nextInnings = await insert(fan.id, { innings: 2, over: 0 });
    const balls = [await simulator.bowlNext(), await simulator.bowlNext(), await simulator.bowlNext()];
    const runs = balls.reduce((sum, b) => sum + b.runs, 0);

    // As if the third ball ended the innings (all out, or the target reached).
    const result = await db.transaction((m) =>
      settlePredictions(m, { ...balls[2], overComplete: false, inningsComplete: true, matchComplete: false }),
    );

    expect(result).toEqual({ scored: 1, voided: 1 });
    expect(await byId(current.id)).toMatchObject({ status: 'scored', overRuns: runs });
    expect((await byId(later.id)).status).toBe('void');
    expect((await byId(nextInnings.id)).status).toBe('pending');
  });

  it('voids whatever is still pending in the run when the match ends', async () => {
    const fan = await signUpFan(app);
    const p = await insert(fan.id, { innings: 2, over: 7 });
    const nextRun = await insert(fan.id, { runNumber: 2, over: 0 });
    const ball = await simulator.bowlNext();
    await db.transaction((m) =>
      settlePredictions(m, { ...ball, innings: 2, over: 3, inningsComplete: true, matchComplete: true }),
    );
    expect((await byId(p.id)).status).toBe('void');
    expect((await byId(nextRun.id)).status).toBe('pending');
  });

  it('a whole simulated run leaves no prediction of that run pending', async () => {
    const fans = await Promise.all(Array.from({ length: 4 }, (_, i) => signUpFan(app, `Fan ${i}`)));
    for (const [i, f] of fans.entries()) {
      for (let over = 0; over < 20; over += 1) await insert(f.id, { over, bucket: (['0-5', '6-10', '11+'] as const)[(over + i) % 3] });
      await insert(f.id, { innings: 2, over: i });
    }
    const balls = await bowlUntil((b) => b.matchComplete);
    const left: unknown[] = await db.query(`SELECT 1 FROM predictions WHERE status = 'pending'`);
    expect(left).toHaveLength(0);
    // Every bowled over of innings 1 was scored, not voided.
    const bowledOvers = new Set(balls.filter((b) => b.innings === 1).map((b) => b.over)).size;
    const scored: { n: number }[] = await db.query(
      `SELECT count(*)::int AS n FROM predictions WHERE status = 'scored' AND innings = 1`,
    );
    expect(scored[0].n).toBe(bowledOvers * fans.length);
  });

  it('voids everything left in a run when an admin starts a new run', async () => {
    const fan = await signUpFan(app);
    const p = await insert(fan.id, { over: 5 });
    await simulator.startNewRun();
    expect((await byId(p.id)).status).toBe('void');
  });
});
