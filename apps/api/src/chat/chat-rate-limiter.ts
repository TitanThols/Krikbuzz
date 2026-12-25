import { HttpException, HttpStatus, Injectable, type OnModuleDestroy } from '@nestjs/common';
import { SlidingWindowRateLimiter } from './rate-limiter.js';

/** The brief: 5 messages per 10 seconds per user; the 6th gets 429. */
export const CHAT_RATE_LIMIT = 5;
export const CHAT_RATE_WINDOW_MS = 10_000;

export class ChatRateLimitedException extends HttpException {
  readonly retryAfterSeconds: number;
  constructor(retryAfterMs: number) {
    const retryAfterSeconds = Math.max(1, Math.ceil(retryAfterMs / 1000));
    super(
      {
        statusCode: HttpStatus.TOO_MANY_REQUESTS,
        message: `Slow down: at most ${CHAT_RATE_LIMIT} messages every ${CHAT_RATE_WINDOW_MS / 1000} seconds. Try again in ${retryAfterSeconds} s.`,
        retryAfterSeconds,
      },
      HttpStatus.TOO_MANY_REQUESTS,
    );
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

@Injectable()
export class ChatRateLimiter implements OnModuleDestroy {
  private readonly limiter = new SlidingWindowRateLimiter(CHAT_RATE_LIMIT, CHAT_RATE_WINDOW_MS);
  private readonly sweeper = setInterval(() => this.limiter.sweep(), 60_000);

  constructor() {
    this.sweeper.unref();
  }

  /** Counts the attempt; throws 429 once the user is over the limit. */
  check(userId: string): void {
    const decision = this.limiter.hit(userId);
    if (!decision.allowed) throw new ChatRateLimitedException(decision.retryAfterMs);
  }

  onModuleDestroy(): void {
    clearInterval(this.sweeper);
  }
}
