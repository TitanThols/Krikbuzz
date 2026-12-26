import { HttpException, HttpStatus, type OnModuleDestroy } from '@nestjs/common';
import { SlidingWindowRateLimiter } from './rate-limiter.js';

/** 429 with a message for the fan and the seconds to wait (the controller also sets Retry-After). */
export class RateLimitedException extends HttpException {
  readonly retryAfterSeconds: number;
  constructor(what: string, limit: number, windowMs: number, retryAfterMs: number) {
    const retryAfterSeconds = Math.max(1, Math.ceil(retryAfterMs / 1000));
    super(
      {
        statusCode: HttpStatus.TOO_MANY_REQUESTS,
        message: `Slow down: at most ${limit} ${what} every ${windowMs / 1000} seconds. Try again in ${retryAfterSeconds} s.`,
        retryAfterSeconds,
      },
      HttpStatus.TOO_MANY_REQUESTS,
    );
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

/** A per-user limit with a periodic sweep of idle users (chat, ask). */
export class UserRateLimiter implements OnModuleDestroy {
  private readonly limiter: SlidingWindowRateLimiter;
  private readonly sweeper: NodeJS.Timeout;

  constructor(
    private readonly what: string,
    readonly limit: number,
    readonly windowMs: number,
  ) {
    this.limiter = new SlidingWindowRateLimiter(limit, windowMs);
    this.sweeper = setInterval(() => this.limiter.sweep(), 60_000);
    this.sweeper.unref();
  }

  /** Counts the attempt; throws 429 once the user is over the limit. */
  check(userId: string): void {
    const decision = this.limiter.hit(userId);
    if (!decision.allowed) throw new RateLimitedException(this.what, this.limit, this.windowMs, decision.retryAfterMs);
  }

  onModuleDestroy(): void {
    clearInterval(this.sweeper);
  }
}
