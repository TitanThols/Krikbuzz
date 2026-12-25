import { Injectable, NotFoundException, UnauthorizedException, UnprocessableEntityException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import type { Repository } from 'typeorm';
import type { AuthUser } from '../auth/auth.types.js';
import { MatchesService } from '../matches/matches.service.js';
import { RealtimeHub } from '../realtime/realtime-hub.js';
import { User } from '../users/user.entity.js';
import { ChatMessage } from './chat-message.entity.js';
import { ChatRateLimiter } from './chat-rate-limiter.js';
import { ModerationService } from './moderation/moderation.service.js';

export const CHAT_HISTORY_SIZE = 50;

/** What fans see, over HTTP and as a `type: "chat"` WebSocket message. */
export interface ChatView {
  type: 'chat';
  id: string;
  matchId: string;
  user: { id: string; name: string };
  text: string;
  ts: number;
}

@Injectable()
export class ChatService {
  constructor(
    @InjectRepository(ChatMessage) private readonly messages: Repository<ChatMessage>,
    private readonly matches: MatchesService,
    private readonly hub: RealtimeHub,
    private readonly rateLimiter: ChatRateLimiter,
    private readonly moderation: ModerationService,
  ) {}

  /**
   * The order matters (D-041): validation already happened (400); then the
   * rate limit (429), before any moderation request is spent; then moderation
   * (422), before anything is stored or broadcast.
   */
  async send(caller: AuthUser, matchId: string, text: string): Promise<ChatView> {
    await this.assertMatch(matchId);
    this.rateLimiter.check(caller.id);
    const decision = await this.moderation.moderate(text);
    if (!decision.allowed) {
      throw new UnprocessableEntityException('Message blocked by moderation. Keep it friendly.');
    }
    return this.post(caller, matchId, text);
  }

  /** Stores and broadcasts a message that has already passed every check. */
  async post(caller: AuthUser, matchId: string, text: string): Promise<ChatView> {
    // The JWT carries only id and role; the display name comes from the database.
    const user = await this.messages.manager.findOne(User, { where: { id: caller.id }, select: { id: true, name: true } });
    if (!user) throw new UnauthorizedException('Account no longer exists');
    const saved = await this.messages.save(this.messages.create({ matchId, userId: user.id, text }));
    const view: ChatView = {
      type: 'chat',
      id: saved.id,
      matchId,
      user: { id: user.id, name: user.name },
      text: saved.text,
      ts: saved.createdAt.getTime(),
    };
    // After the insert has committed, like balls: nobody sees a message that isn't stored.
    this.hub.broadcast(matchId, JSON.stringify(view));
    return view;
  }

  /** The latest messages, oldest first (the order a chat log reads in). */
  async recent(matchId: string, limit = CHAT_HISTORY_SIZE): Promise<ChatView[]> {
    const rows = await this.messages.find({
      where: { matchId },
      relations: { user: true },
      order: { createdAt: 'DESC' },
      take: limit,
    });
    return rows.reverse().map((m) => ({
      type: 'chat',
      id: m.id,
      matchId: m.matchId,
      user: { id: m.userId, name: m.user?.name ?? 'Fan' },
      text: m.text,
      ts: m.createdAt.getTime(),
    }));
  }

  async assertMatch(matchId: string): Promise<void> {
    if (!(await this.matches.exists(matchId))) throw new NotFoundException(`Match ${matchId} not found`);
  }
}
