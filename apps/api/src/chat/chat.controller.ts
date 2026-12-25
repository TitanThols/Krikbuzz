import { Body, Controller, Get, Param, Post, Res } from '@nestjs/common';
import type { Response } from 'express';
import type { AuthUser } from '../auth/auth.types.js';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { Public } from '../auth/decorators/public.decorator.js';
import { ChatRateLimitedException } from './chat-rate-limiter.js';
import { type ChatView, ChatService } from './chat.service.js';
import { SendChatDto } from './dto/send-chat.dto.js';

@Controller('matches')
export class ChatController {
  constructor(private readonly chat: ChatService) {}

  /** Needs a token (global guard). Body: { text }. 400 / 401 / 404 / 422 / 429. */
  @Post(':id/chat')
  async send(
    @Param('id') matchId: string,
    @Body() dto: SendChatDto,
    @CurrentUser() user: AuthUser,
    @Res({ passthrough: true }) res: Response,
  ): Promise<{ message: ChatView }> {
    try {
      return { message: await this.chat.send(user, matchId, dto.text) };
    } catch (err) {
      if (err instanceof ChatRateLimitedException) res.setHeader('Retry-After', String(err.retryAfterSeconds));
      throw err;
    }
  }

  @Public()
  @Get(':id/chat')
  async history(@Param('id') matchId: string): Promise<{ messages: ChatView[] }> {
    await this.chat.assertMatch(matchId);
    return { messages: await this.chat.recent(matchId) };
  }
}
