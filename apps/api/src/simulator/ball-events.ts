import { Injectable, Logger } from '@nestjs/common';

/** A ball that has been committed to the database. */
export interface CommittedBall {
  matchId: string;
  seq: number;
  /** The serialised ball message. Built once; every client gets these exact bytes. */
  message: string;
}

type Listener = (ball: CommittedBall) => void;

/**
 * In-process publish/subscribe for committed balls. The simulator publishes
 * only after its transaction commits; the WebSocket hub subscribes.
 * Listeners run synchronously, in publish order, so seq order is preserved.
 */
@Injectable()
export class BallEvents {
  private readonly logger = new Logger(BallEvents.name);
  private readonly listeners = new Set<Listener>();

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  publish(ball: CommittedBall): void {
    for (const listener of this.listeners) {
      try {
        listener(ball);
      } catch (err) {
        // One broken listener must not stop the others (or the simulator).
        this.logger.error(`Ball listener failed for seq ${ball.seq}`, err as Error);
      }
    }
  }
}
