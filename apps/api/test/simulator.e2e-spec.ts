import type { INestApplication } from '@nestjs/common';
import type { App } from 'supertest/types.js';
import { DataSource } from 'typeorm';
import { Ball } from '../src/matches/ball.entity.js';
import { Match } from '../src/matches/match.entity.js';
import { applyBall } from '../src/scoring/index.js';
import { BallEvents, type CommittedBall } from '../src/simulator/ball-events.js';
import { generateDemoMatch, initialState, seedForRun } from '../src/simulator/demo-script.js';
import { DEMO_MATCH_ID, SIMULATOR_LOCK_KEY, SimulatorService } from '../src/simulator/simulator.service.js';
import { createTestApp, resetDatabase } from './helpers/test-app.js';

describe('Demo simulator (integration)', () => {
  let app: INestApplication<App>;
  let simulator: SimulatorService;
  let db: DataSource;

  const demoRow = () => db.getRepository(Match).findOneByOrFail({ id: DEMO_MATCH_ID });
  const storedSeqs = async () =>
    (await db.getRepository(Ball).find({ order: { seq: 'ASC' } })).map((b) => b.seq);

  beforeAll(async () => {
    app = await createTestApp();
    simulator = app.get(SimulatorService);
    db = app.get(DataSource);
  });

  beforeEach(async () => {
    await resetDatabase(app);
    await simulator.ensureDemoMatch();
  });

  afterAll(async () => {
    await app.close();
  });

  it('creates the demo match at run 1 with no balls', async () => {
    const row = await demoRow();
    expect(row).toMatchObject({ runNumber: 1, seed: seedForRun(1), nextDelivery: 0, lastSeq: 0 });
    expect(row.state.status).toBe('in_progress');
    await simulator.ensureDemoMatch(); // idempotent
    expect(await db.getRepository(Match).count()).toBe(1);
  });

  it('stores the ball and the new match state together', async () => {
    const ball = await simulator.bowlNext();
    expect(ball).toMatchObject({ type: 'ball', matchId: 'demo', seq: 1, run: 1, innings: 1, over: 0 });

    const row = await demoRow();
    expect(row).toMatchObject({ lastSeq: 1, nextDelivery: 1 });
    const script = generateDemoMatch(seedForRun(1));
    expect(row.state).toEqual(applyBall(initialState(script), script.deliveries[0]));

    const stored = await db.getRepository(Ball).findOneByOrFail({ matchId: 'demo', seq: 1 });
    expect(JSON.parse(stored.message)).toEqual(ball);
  });

  it('gives concurrent calls consecutive seqs with no gaps or duplicates', async () => {
    const balls = await Promise.all(Array.from({ length: 10 }, () => simulator.bowlNext()));
    expect(balls.map((b) => b.seq).sort((a, b) => a - b)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(await storedSeqs()).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  });

  it('publishes each ball once, in order, only after it is committed', async () => {
    // Count transactions that have fully resolved (COMMIT done) before each publish.
    let committed = 0;
    const original = db.transaction.bind(db) as (...args: unknown[]) => Promise<unknown>;
    const spy = vi.spyOn(db, 'transaction').mockImplementation((async (...args: unknown[]) => {
      const result = await original(...args);
      committed += 1;
      return result;
    }) as never);
    const seen: CommittedBall[] = [];
    const committedAtPublish: number[] = [];
    const visibleAtPublish: Promise<number>[] = [];
    const unsubscribe = app.get(BallEvents).subscribe((ball) => {
      seen.push(ball);
      committedAtPublish.push(committed);
      visibleAtPublish.push(db.getRepository(Ball).countBy({ matchId: 'demo', seq: ball.seq }));
    });
    try {
      for (let i = 0; i < 3; i++) await simulator.bowlNext();
    } finally {
      unsubscribe();
      spy.mockRestore();
    }
    expect(seen.map((b) => b.seq)).toEqual([1, 2, 3]);
    // Ball n is published after transaction n has committed, never inside it.
    expect(committedAtPublish).toEqual([1, 2, 3]);
    expect(await Promise.all(visibleAtPublish)).toEqual([1, 1, 1]);
    expect(JSON.parse(seen[0].message)).toMatchObject({ type: 'ball', seq: 1 });
  });

  it('continues from the last stored ball after a restart', async () => {
    for (let i = 0; i < 3; i++) await simulator.bowlNext();
    await app.close();
    app = await createTestApp(); // a fresh process: no in-memory state survives
    simulator = app.get(SimulatorService);
    db = app.get(DataSource);

    const ball = await simulator.bowlNext();
    expect(ball.seq).toBe(4);
    const script = generateDemoMatch(seedForRun(1));
    expect(ball.bowler).toBe(script.deliveries[3].bowler);
    expect(await demoRow()).toMatchObject({ lastSeq: 4, nextDelivery: 4 });
  });

  it('loops: after the final ball a new run starts on the next tick, seq keeps counting', async () => {
    const script = generateDemoMatch(seedForRun(1));
    const finished = script.deliveries.reduce(applyBall, initialState(script));
    await db.getRepository(Match).update(
      { id: DEMO_MATCH_ID },
      { state: finished, nextDelivery: script.deliveries.length, lastSeq: 500 },
    );

    const ball = await simulator.bowlNext();
    expect(ball).toMatchObject({ seq: 501, run: 2, innings: 1, over: 0 });
    expect(await demoRow()).toMatchObject({ runNumber: 2, seed: seedForRun(2), nextDelivery: 1 });
  });

  it('startNewRun moves to the next seed without stopping the match', async () => {
    await simulator.bowlNext();
    await expect(simulator.startNewRun()).resolves.toEqual({ run: 2 });
    const ball = await simulator.bowlNext();
    expect(ball).toMatchObject({ seq: 2, run: 2, innings: 1, over: 0 });
  });

  it('only ticks while it holds the advisory lock', async () => {
    // Another "instance" holds the lock.
    const other = db.createQueryRunner();
    await other.connect();
    await other.query('SELECT pg_advisory_lock($1)', [SIMULATOR_LOCK_KEY]);
    try {
      simulator.start();
      await sleep(400);
      expect(simulator.isLeader).toBe(false);
      expect(await storedSeqs()).toEqual([]);

      await other.query('SELECT pg_advisory_unlock($1)', [SIMULATOR_LOCK_KEY]);
      await waitFor(async () => (await storedSeqs()).length >= 3, 4000);
      expect(simulator.isLeader).toBe(true);
    } finally {
      await simulator.onModuleDestroy(); // stop ticking and release the lock
      await other.release();
    }
    const seqs = await storedSeqs();
    expect(seqs).toEqual(seqs.map((_, i) => i + 1));
  });
});

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function waitFor(check: () => Promise<boolean>, timeoutMs: number): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (!(await check())) {
    if (Date.now() > deadline) throw new Error('Timed out waiting for condition');
    await sleep(50);
  }
}
