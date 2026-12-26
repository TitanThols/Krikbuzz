import { Injectable } from '@nestjs/common';
import { UserRateLimiter } from '../common/user-rate-limiter.js';

/** Each question may cost two model calls: 5 per 30 s per user is plenty for a fan, and caps spend. */
@Injectable()
export class AskRateLimiter extends UserRateLimiter {
  constructor() {
    super('questions', 5, 30_000);
  }
}
