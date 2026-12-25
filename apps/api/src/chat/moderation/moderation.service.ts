import { Inject, Injectable, Logger, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { EnvironmentVariables } from '../../config/env.validation.js';
import { moderateLocally } from './local-moderator.js';
import { type FetchLike, OpenAiModerator } from './openai-moderator.js';

export type ModerationSource = 'local' | 'openai' | 'local-fallback';

export interface ModerationDecision {
  allowed: boolean;
  /** Who decided: the blocklist, OpenAI, or the blocklist because OpenAI failed. */
  source: ModerationSource;
}

/** Lets tests swap in a fake fetch without touching the network. */
export const MODERATION_FETCH = Symbol('MODERATION_FETCH');

/**
 * D-041: local blocklist first (instant, free, handles Hindi/Hinglish) →
 * OpenAI moderation with a short timeout for what the list can't judge →
 * if OpenAI fails or is slow, keep the local result and log it. Chat never
 * waits longer than the timeout and never goes down with the provider.
 */
@Injectable()
export class ModerationService {
  private readonly logger = new Logger(ModerationService.name);
  private readonly remote: OpenAiModerator | null;

  constructor(
    config: ConfigService<EnvironmentVariables, true>,
    @Optional() @Inject(MODERATION_FETCH) fetchImpl?: FetchLike,
  ) {
    const key = config.get('OPENAI_API_KEY', { infer: true });
    this.remote = key
      ? new OpenAiModerator(key, config.get('MODERATION_TIMEOUT_MS', { infer: true }), fetchImpl)
      : null;
  }

  get usesOpenAi(): boolean {
    return this.remote !== null;
  }

  async moderate(text: string): Promise<ModerationDecision> {
    const local = moderateLocally(text);
    if (local.blocked) {
      this.logger.log(`Chat message blocked locally (${local.rule})`);
      return { allowed: false, source: 'local' };
    }
    if (!this.remote) return { allowed: true, source: 'local' };

    try {
      const verdict = await this.remote.check(text);
      if (verdict.blocked) this.logger.log(`Chat message blocked by OpenAI (${verdict.categories.join(', ')})`);
      return { allowed: !verdict.blocked, source: 'openai' };
    } catch (err) {
      // Never log the text or the key; the reason is enough to spot an outage.
      this.logger.warn(`OpenAI moderation failed, using the local result: ${(err as Error).message}`);
      return { allowed: true, source: 'local-fallback' };
    }
  }
}
