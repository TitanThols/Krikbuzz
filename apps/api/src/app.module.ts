import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from './auth/auth.module.js';
import { type EnvironmentVariables, validateEnv } from './config/env.validation.js';
import { buildDataSourceOptions } from './database/data-source-options.js';
import { HealthModule } from './health/health.module.js';
import { MatchesModule } from './matches/matches.module.js';
import { AiModule } from './ai/ai.module.js';
import { AskModule } from './ask/ask.module.js';
import { ChatModule } from './chat/chat.module.js';
import { CommentaryModule } from './commentary/commentary.module.js';
import { PredictionsModule } from './predictions/predictions.module.js';
import { RealtimeModule } from './realtime/realtime.module.js';
import { SimulatorModule } from './simulator/simulator.module.js';

/**
 * Root module. Feature modules (auth, matches, realtime, ...) are added to
 * `imports` as they are built.
 */
@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      cache: true,
      // Local dev: apps/api/.env or the repo-root .env. In production the host
      // injects real environment variables, which always win over files.
      envFilePath: ['.env', '../../.env'],
      validate: validateEnv,
    }),
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService<EnvironmentVariables, true>) =>
        buildDataSourceOptions(config.get('DATABASE_URL', { infer: true })),
    }),
    HealthModule,
    AuthModule,
    SimulatorModule,
    MatchesModule,
    RealtimeModule,
    AiModule,
    PredictionsModule,
    ChatModule,
    CommentaryModule,
    AskModule,
  ],
})
export class AppModule {}
