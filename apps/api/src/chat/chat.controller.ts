import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import type { AuthUser } from '../auth/auth.types.js';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { Public } from '../auth/decorators/public.decorator.js';
import { type ChatView, ChatService } from './chat.service.js';
import { SendChatDto } from './dto/send-chat.dto.js';

@Controller('matches')
export class ChatController {
  constructor(private readonly chat: ChatService) {}

  /** Needs a token (global guard). Body: { text }. */
  @Post(':id/chat')
  async send(
    @Param('id') matchId: string,
    @Body() dto: SendChatDto,
    @CurrentUser() user: AuthUser,
  ): Promise<{ message: ChatView }> {
    await this.chat.assertMatch(matchId);
    return { message: await this.chat.post(user, matchId, dto.text) };
  }

  @Public()
  @Get(':id/chat')
  async history(@Param('id') matchId: string): Promise<{ messages: ChatView[] }> {
    await this.chat.assertMatch(matchId);
    return { messages: await this.chat.recent(matchId) };
  }
}
