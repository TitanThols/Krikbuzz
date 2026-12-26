import { Module } from '@nestjs/common';
import { AskController } from './ask.controller.js';
import { AskExecutor } from './ask-executor.js';
import { AskRateLimiter } from './ask-rate-limiter.js';
import { AskService } from './ask.service.js';

@Module({
  controllers: [AskController],
  providers: [AskService, AskExecutor, AskRateLimiter],
})
export class AskModule {}
