import { Injectable } from '@nestjs/common';
import { UserRateLimiter } from '../common/user-rate-limiter.js';

/** The brief: 5 messages per 10 seconds per user; the 6th gets 429. */
export const CHAT_RATE_LIMIT = 5;
export const CHAT_RATE_WINDOW_MS = 10_000;

@Injectable()
export class ChatRateLimiter extends UserRateLimiter {
  constructor() {
    super('messages', CHAT_RATE_LIMIT, CHAT_RATE_WINDOW_MS);
  }
}
