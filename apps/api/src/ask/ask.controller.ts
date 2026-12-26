import { Body, Controller, HttpCode, Param, Post, Res } from '@nestjs/common';
import type { Response } from 'express';
import type { AuthUser } from '../auth/auth.types.js';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { RateLimitedException } from '../common/user-rate-limiter.js';
import { type AskAnswer, AskService } from './ask.service.js';
import { AskDto } from './dto/ask.dto.js';

@Controller('matches')
export class AskController {
  constructor(private readonly ask: AskService) {}

  /** Needs a token. Body { question } → 200 { answer, query, source }. 400 / 401 / 404 / 429. */
  @Post(':id/ask')
  @HttpCode(200)
  async answer(
    @Param('id') matchId: string,
    @Body() dto: AskDto,
    @CurrentUser() user: AuthUser,
    @Res({ passthrough: true }) res: Response,
  ): Promise<AskAnswer> {
    try {
      return await this.ask.ask(user, matchId, dto.question);
    } catch (err) {
      if (err instanceof RateLimitedException) res.setHeader('Retry-After', String(err.retryAfterSeconds));
      throw err;
    }
  }
}
