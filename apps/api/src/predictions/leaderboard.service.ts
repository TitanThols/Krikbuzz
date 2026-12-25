import { Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { RealtimeHub } from '../realtime/realtime-hub.js';
import { BallEvents, type CommittedBall } from '../simulator/ball-events.js';

export const LEADERBOARD_SIZE = 20;

export interface LeaderboardEntry {
  rank: number;
  userId: string;
  name: string;
  points: number;
  /** Predictions scored so far (voided ones don't count). */
  predictions: number;
  /** Of those, how many hit the right bucket (10 points). */
  correct: number;
}

export interface LeaderboardMessage {
  type: 'leaderboard';
  matchId: string;
  /** The ball after which this was computed; lets a client ignore an older copy. */
  afterSeq: number;
  leaderboard: LeaderboardEntry[];
}

/**
 * Totals across every demo run of a match: points accumulate over loops and,
 * living in Postgres, survive restarts. Public data: names only, never emails.
 */
@Injectable()
export class LeaderboardService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(LeaderboardService.name);
  private unsubscribe: (() => void) | null = null;
  /** Pushes run one after another, so an older board can't overtake a newer one. */
  private queue: Promise<void> = Promise.resolve();

  constructor(
    private readonly dataSource: DataSource,
    private readonly events: BallEvents,
    private readonly hub: RealtimeHub,
  ) {}

  onModuleInit(): void {
    this.unsubscribe = this.events.subscribe((ball) => this.onBall(ball));
  }

  onModuleDestroy(): void {
    this.unsubscribe?.();
  }

  async top(matchId: string, limit = LEADERBOARD_SIZE): Promise<LeaderboardEntry[]> {
    const rows: LeaderboardEntry[] = await this.dataSource.query(
      `SELECT RANK() OVER (ORDER BY SUM(p.points) DESC)::int  AS rank,
              u.id                                            AS "userId",
              u.name                                          AS name,
              SUM(p.points)::int                              AS points,
              COUNT(*)::int                                   AS predictions,
              COUNT(*) FILTER (WHERE p.points = 10)::int      AS correct
       FROM predictions p
       JOIN users u ON u.id = p.user_id
       WHERE p.match_id = $1 AND p.status = 'scored'
       GROUP BY u.id, u.name
       ORDER BY points DESC, correct DESC, u.name, u.id
       LIMIT $2`,
      [matchId, limit],
    );
    return rows;
  }

  /** Points change only when an over, innings or match ends: push then. */
  private onBall(ball: CommittedBall): void {
    const { overComplete, inningsComplete, matchComplete } = JSON.parse(ball.message) as {
      overComplete: boolean;
      inningsComplete: boolean;
      matchComplete: boolean;
    };
    if (!overComplete && !inningsComplete && !matchComplete) return;
    this.queue = this.queue.then(() => this.push(ball.matchId, ball.seq));
  }

  private async push(matchId: string, afterSeq: number): Promise<void> {
    try {
      const message: LeaderboardMessage = { type: 'leaderboard', matchId, afterSeq, leaderboard: await this.top(matchId) };
      this.hub.broadcast(matchId, JSON.stringify(message));
    } catch (err) {
      // A missed push is harmless: the next over end sends the whole board again.
      this.logger.warn(`Leaderboard push failed: ${(err as Error).message}`);
    }
  }

  /** Waits for queued pushes (tests and shutdown). */
  idle(): Promise<void> {
    return this.queue;
  }
}
