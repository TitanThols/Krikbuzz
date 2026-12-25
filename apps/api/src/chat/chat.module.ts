import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { MatchesModule } from '../matches/matches.module.js';
import { RealtimeModule } from '../realtime/realtime.module.js';
import { ChatMessage } from './chat-message.entity.js';
import { ChatController } from './chat.controller.js';
import { ChatRateLimiter } from './chat-rate-limiter.js';
import { ChatService } from './chat.service.js';
import { ModerationService } from './moderation/moderation.service.js';

@Module({
  imports: [TypeOrmModule.forFeature([ChatMessage]), MatchesModule, RealtimeModule],
  controllers: [ChatController],
  providers: [ChatService, ChatRateLimiter, ModerationService],
})
export class ChatModule {}
