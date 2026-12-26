import { Global, Logger, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { EnvironmentVariables } from '../config/env.validation.js';
import { LLM_PROVIDER, type LlmProvider } from './llm-provider.js';
import { OpenAiProvider } from './openai-provider.js';

/**
 * Provides LLM_PROVIDER app-wide: the OpenAI provider when OPENAI_API_KEY is
 * set, otherwise null (templates only). Tests override the token with a fake.
 */
@Global()
@Module({
  providers: [
    {
      provide: LLM_PROVIDER,
      inject: [ConfigService],
      useFactory: (config: ConfigService<EnvironmentVariables, true>): LlmProvider | null => {
        const key = config.get('OPENAI_API_KEY', { infer: true });
        const logger = new Logger('AiModule');
        if (!key) {
          logger.log('No OPENAI_API_KEY: AI commentary and Ask use templates only');
          return null;
        }
        const model = config.get('OPENAI_MODEL', { infer: true });
        logger.log(`AI features use OpenAI ${model}`);
        return new OpenAiProvider(key, model, config.get('AI_TIMEOUT_MS', { infer: true }));
      },
    },
  ],
  exports: [LLM_PROVIDER],
})
export class AiModule {}
