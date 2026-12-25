import type { EntityManager } from 'typeorm';
import { Ball } from '../matches/ball.entity.js';
import { BUCKETS, pointsFor } from './buckets.js';
import { Prediction } from './prediction.entity.js';

/** The parts of a ball that decide what gets settled. */
export interface SettlingBall {
  matchId: string;
  run: number;
  innings: number;
  over: number;
  overComplete: boolean;
  inningsComplete: boolean;
  matchComplete: boolean;
}

export interface SettleResult {
  scored: number;
  voided: number;
}

/**
 * Scores and voids predictions after a ball. Call it inside the ball's own
 * transaction (after the ball is inserted), so a ball and the points it
 * settles commit together or not at all.
 *
 * Idempotent: every statement only touches rows still `pending`, so settling
 * the same over twice changes nothing the second time and never awards twice.
 *
 * - An over that ends, or an innings that ends mid-over, is scored on the runs
 *   actually bowled in it (extras included), summed from the stored balls.
 * - When an innings ends, its later overs will never be bowled: void them.
 * - When the match ends, anything still pending in that run is voided.
 */
export async function settlePredictions(manager: EntityManager, ball: SettlingBall): Promise<SettleResult> {
  const result: SettleResult = { scored: 0, voided: 0 };
  const thisRun = { matchId: ball.matchId, runNumber: ball.run };

  if (ball.overComplete || ball.inningsComplete) {
    const sum = await manager
      .createQueryBuilder(Ball, 'b')
      .select('COALESCE(SUM(b.total_runs), 0)::int', 'runs')
      .where('b.match_id = :matchId AND b.run_number = :run AND b.innings = :innings AND b.over = :over', ball)
      .getRawOne<{ runs: number }>();
    const overRuns = sum?.runs ?? 0;
    // One UPDATE per bucket keeps pointsFor() the only definition of scoring.
    for (const bucket of BUCKETS) {
      const res = await manager.update(
        Prediction,
        { ...thisRun, innings: ball.innings, over: ball.over, bucket, status: 'pending' },
        { status: 'scored', points: pointsFor(bucket, overRuns), overRuns, settledAt: () => 'now()' },
      );
      result.scored += res.affected ?? 0;
    }
  }

  // matchComplete always comes with inningsComplete (the last innings ended).
  if (ball.inningsComplete) {
    const query = manager
      .createQueryBuilder()
      .update(Prediction)
      .set({ status: 'void', settledAt: () => 'now()' })
      .where('match_id = :matchId AND run_number = :run AND status = :pending', { ...ball, pending: 'pending' });
    if (!ball.matchComplete) query.andWhere('innings = :innings AND over > :over', ball);
    result.voided += (await query.execute()).affected ?? 0;
  }

  return result;
}

/** An admin restarted the loop mid-run: nothing pending in older runs will ever be bowled. */
export async function voidUnfinishedRuns(manager: EntityManager, matchId: string, beforeRun: number): Promise<number> {
  const res = await manager
    .createQueryBuilder()
    .update(Prediction)
    .set({ status: 'void', settledAt: () => 'now()' })
    .where('match_id = :matchId AND run_number < :beforeRun AND status = :pending', {
      matchId,
      beforeRun,
      pending: 'pending',
    })
    .execute();
  return res.affected ?? 0;
}
