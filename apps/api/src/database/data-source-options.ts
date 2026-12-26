import type { DataSourceOptions } from 'typeorm';
import { Ball } from '../matches/ball.entity.js';
import { ChatMessage } from '../chat/chat-message.entity.js';
import { BallCommentary } from '../commentary/ball-commentary.entity.js';
import { Match } from '../matches/match.entity.js';
import { Prediction } from '../predictions/prediction.entity.js';
import { User } from '../users/user.entity.js';
import { CreateUsers1798032141832 } from './migrations/1798032141832-CreateUsers.js';
import { CreateMatchesAndBalls1798179240000 } from './migrations/1798179240000-CreateMatchesAndBalls.js';
import { CreatePredictions1798188910000 } from './migrations/1798188910000-CreatePredictions.js';
import { CreateChatMessages1798189912000 } from './migrations/1798189912000-CreateChatMessages.js';
import { CreateBallCommentary1798292425000 } from './migrations/1798292425000-CreateBallCommentary.js';

/**
 * One definition of the database connection, shared by the Nest app, the
 * TypeORM CLI and the test setup, so they always agree on entities and migrations.
 *
 * Entities and migrations are listed as classes rather than file globs: globs
 * depend on whether code runs from src/ or dist/ and are fragile with ES modules.
 * Add each new migration to the end of the list.
 */
export function buildDataSourceOptions(url: string): DataSourceOptions {
  return {
    type: 'postgres',
    url,
    entities: [User, Match, Ball, Prediction, ChatMessage, BallCommentary],
    migrations: [
      CreateUsers1798032141832,
      CreateMatchesAndBalls1798179240000,
      CreatePredictions1798188910000,
      CreateChatMessages1798189912000,
      CreateBallCommentary1798292425000,
    ],
    // UUID defaults use the built-in gen_random_uuid() (Postgres 13+).
    uuidExtension: 'pgcrypto',
    // Never let TypeORM alter the schema on its own: every change is a reviewed migration.
    synchronize: false,
    migrationsRun: false,
    // Run each pending migration in its own transaction, so a failure rolls back cleanly.
    migrationsTransactionMode: 'each',
  };
}
