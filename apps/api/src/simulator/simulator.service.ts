import { Injectable, Logger, type OnApplicationBootstrap, type OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DataSource, type EntityManager, type QueryRunner } from 'typeorm';
import type { EnvironmentVariables } from '../config/env.validation.js';
import { Ball } from '../matches/ball.entity.js';
import { buildBallMessage, type BallMessage } from '../matches/ball-message.js';
import { Match } from '../matches/match.entity.js';
import { settlePredictions, voidUnfinishedRuns } from '../predictions/settle-predictions.js';
import { applyBall } from '../scoring/index.js';
import { BallEvents } from './ball-events.js';
import { type DemoScript, generateDemoMatch, initialState, seedForRun } from './demo-script.js';

export const DEMO_MATCH_ID = 'demo';
const DEMO_MATCH_NAME = 'Mangrove Monsoons vs Deccan Sandpipers (demo)';
/** Arbitrary app-wide key for pg_try_advisory_lock: "only one simulator". */
export const SIMULATOR_LOCK_KEY = 7_310_001;
const LEADER_RETRY_MS = 1000;

/**
 * Runs the demo match forever (D-008, D-010, D-011).
 * - Only the instance holding a Postgres advisory lock ticks.
 * - Each tick stores the ball and the new match state in ONE transaction and
 *   publishes the ball only after that transaction commits.
 * - All writes go through `serialize`, so ticks and admin calls never overlap.
 */
@Injectable()
export class SimulatorService implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(SimulatorService.name);
  private readonly scripts = new Map<number, DemoScript>();
  private readonly tickMs: number;
  private queue: Promise<unknown> = Promise.resolve();
  /** Dedicated connection holding the advisory lock; never returned to the pool while leading. */
  private lockRunner: QueryRunner | null = null;
  private timer: NodeJS.Timeout | null = null;
  private stopped = false;
  private started = false;
  private readonly enabled: boolean;

  constructor(
    private readonly dataSource: DataSource,
    private readonly events: BallEvents,
    config: ConfigService<EnvironmentVariables, true>,
  ) {
    this.tickMs = config.get('SIMULATOR_TICK_MS', { infer: true });
    this.enabled = config.get('SIMULATOR_ENABLED', { infer: true }) === 'true';
  }

  async onApplicationBootstrap(): Promise<void> {
    await this.ensureDemoMatch();
    if (this.enabled) this.start();
  }

  /** Starts competing for the simulator lock. Idempotent. */
  start(): void {
    if (this.started) return;
    this.started = true;
    this.stopped = false;
    void this.tryBecomeLeader();
  }

  get isLeader(): boolean {
    return this.lockRunner !== null;
  }

  /** Creates the demo match row (run 1) if it does not exist yet. */
  async ensureDemoMatch(): Promise<void> {
    const seed = seedForRun(1);
    await this.dataSource
      .createQueryBuilder()
      .insert()
      .into(Match)
      .values({
        id: DEMO_MATCH_ID,
        name: DEMO_MATCH_NAME,
        runNumber: 1,
        seed,
        nextDelivery: 0,
        lastSeq: 0,
        state: initialState(this.script(seed)),
      })
      .orIgnore() // ON CONFLICT DO NOTHING: safe on every boot and from several instances
      .execute();
  }

  /** Bowls the next demo delivery now. Used by the tick and by POST /simulate. */
  bowlNext(): Promise<BallMessage> {
    return this.serialize(() => this.advance());
  }

  /** Ends the current loop and starts the next seed; the next tick bowls its first ball. */
  startNewRun(): Promise<{ run: number }> {
    return this.serialize(() =>
      this.dataSource.transaction(async (manager) => {
        const match = await this.lockDemoRow(manager);
        const run = match.runNumber + 1;
        const seed = seedForRun(run);
        await manager.update(Match, { id: DEMO_MATCH_ID }, {
          runNumber: run,
          seed,
          nextDelivery: 0,
          state: initialState(this.script(seed)),
        });
        await voidUnfinishedRuns(manager, DEMO_MATCH_ID, run);
        this.logger.log(`Demo run ${run} started by admin (seed ${seed})`);
        return { run };
      }),
    );
  }

  private async advance(): Promise<BallMessage> {
    const { message, serialized } = await this.dataSource.transaction(async (manager) => {
      const match = await this.lockDemoRow(manager);
      let { runNumber: run, seed, nextDelivery, state } = match;

      // The previous run finished: the loop restarts on this same tick (no pause).
      if (state.status === 'complete') {
        run += 1;
        seed = seedForRun(run);
        nextDelivery = 0;
        state = initialState(this.script(seed));
        this.logger.log(`Demo run ${run} started (seed ${seed})`);
      }

      const delivery = this.script(seed).deliveries[nextDelivery];
      if (!delivery) throw new Error(`Run ${run} has no delivery ${nextDelivery}`);
      const next = applyBall(state, delivery);
      const seq = match.lastSeq + 1; // belongs to the match: never resets between runs
      const message = buildBallMessage(DEMO_MATCH_ID, seq, run, next, Date.now());
      const serialized = JSON.stringify(message); // serialised exactly once

      await manager.insert(Ball, {
        matchId: DEMO_MATCH_ID,
        seq,
        runNumber: run,
        innings: message.innings,
        over: message.over,
        ballInOver: message.ball,
        legal: message.legal,
        totalRuns: message.runs,
        isWicket: message.wicket !== null,
        message: serialized,
      });
      // Same transaction as the ball: an over's points exist exactly when its last ball does.
      await settlePredictions(manager, message);
      await manager.update(Match, { id: DEMO_MATCH_ID }, {
        runNumber: run,
        seed,
        nextDelivery: nextDelivery + 1,
        lastSeq: seq,
        state: next,
      });
      return { message, serialized };
    });

    // Only now is the ball durable: safe to tell clients about it.
    this.events.publish({ matchId: message.matchId, seq: message.seq, message: serialized });
    return message;
  }

  /** SELECT ... FOR UPDATE: concurrent writers (another instance, an admin call) wait here. */
  private async lockDemoRow(manager: EntityManager): Promise<Match> {
    const match = await manager.findOne(Match, {
      where: { id: DEMO_MATCH_ID },
      lock: { mode: 'pessimistic_write' },
    });
    if (!match) throw new Error('Demo match row is missing');
    return match;
  }

  private script(seed: number): DemoScript {
    let script = this.scripts.get(seed);
    if (!script) {
      script = generateDemoMatch(seed);
      this.scripts.set(seed, script);
    }
    return script;
  }

  /** Runs writes one at a time, in call order, even if one of them fails. */
  private serialize<T>(fn: () => Promise<T>): Promise<T> {
    const result = this.queue.then(fn, fn);
    this.queue = result.catch(() => undefined);
    return result;
  }

  // --- Leader election and ticking -------------------------------------------

  private async tryBecomeLeader(): Promise<void> {
    this.timer = null;
    if (this.stopped) return;
    const runner = this.dataSource.createQueryRunner();
    try {
      await runner.connect();
      const [{ locked }] = await runner.query('SELECT pg_try_advisory_lock($1) AS locked', [
        SIMULATOR_LOCK_KEY,
      ]);
      if (locked && !this.stopped) {
        this.lockRunner = runner;
        this.logger.log('Acquired the simulator lock: this instance runs the demo match');
        this.scheduleTick(0);
        return;
      }
      if (locked) await runner.query('SELECT pg_advisory_unlock($1)', [SIMULATOR_LOCK_KEY]);
    } catch (err) {
      this.logger.warn(`Simulator lock attempt failed: ${(err as Error).message}`);
    }
    await runner.release().catch(() => undefined);
    if (!this.stopped) this.timer = setTimeout(() => void this.tryBecomeLeader(), LEADER_RETRY_MS);
  }

  private scheduleTick(delay: number): void {
    // Chained setTimeout, not setInterval: a slow tick can never overlap the next one.
    this.timer = setTimeout(() => void this.tick(), delay);
  }

  private async tick(): Promise<void> {
    this.timer = null;
    if (this.stopped || !this.lockRunner) return;
    const started = Date.now();
    try {
      // If the lock connection died, Postgres already released the lock: step down.
      await this.lockRunner.query('SELECT 1');
    } catch {
      this.logger.warn('Lost the simulator lock connection; re-electing');
      await this.lockRunner.release().catch(() => undefined);
      this.lockRunner = null;
      void this.tryBecomeLeader();
      return;
    }
    try {
      await this.bowlNext();
    } catch (err) {
      this.logger.error('Demo tick failed', err as Error);
    }
    if (!this.stopped) this.scheduleTick(Math.max(0, this.tickMs - (Date.now() - started)));
  }

  /** Runs before TypeORM closes its pool: stop ticking, finish in-flight work, release the lock. */
  async onModuleDestroy(): Promise<void> {
    this.stopped = true;
    this.started = false;
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    await this.queue;
    const runner = this.lockRunner;
    this.lockRunner = null;
    if (runner) {
      await runner.query('SELECT pg_advisory_unlock($1)', [SIMULATOR_LOCK_KEY]).catch(() => undefined);
      await runner.release().catch(() => undefined);
    }
  }
}
