import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { MoreThan, type Repository } from 'typeorm';
import { Ball } from './ball.entity.js';

export interface StoredBallMessage {
  seq: number;
  /** The ball message exactly as it was broadcast. */
  message: string;
}

export const HISTORY_BATCH_SIZE = 1000;

/**
 * Reads stored balls in seq order, in batches (keyset pagination:
 * `seq > last ORDER BY seq LIMIT n`), so replaying a long history never holds
 * it all in memory (D-009). Used by GET /balls and by WebSocket replay.
 *
 * Why batches can't skip a ball: the simulator assigns seq while holding the
 * match row lock, so balls commit in seq order. A ball that commits between two
 * batches has a higher seq than anything already read, and the next batch picks it up.
 */
@Injectable()
export class BallHistoryService {
  constructor(@InjectRepository(Ball) private readonly balls: Repository<Ball>) {}

  async *after(
    matchId: string,
    since: number,
    batchSize = HISTORY_BATCH_SIZE,
  ): AsyncGenerator<StoredBallMessage[]> {
    let after = since;
    for (;;) {
      const rows = await this.balls.find({
        select: { seq: true, message: true },
        where: { matchId, seq: MoreThan(after) },
        order: { seq: 'ASC' },
        take: batchSize,
      });
      if (rows.length > 0) yield rows;
      if (rows.length < batchSize) return;
      after = rows[rows.length - 1].seq;
    }
  }
}
