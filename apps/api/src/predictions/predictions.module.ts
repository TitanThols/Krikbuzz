import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { MatchesModule } from '../matches/matches.module.js';
import { RealtimeModule } from '../realtime/realtime.module.js';
import { SimulatorModule } from '../simulator/simulator.module.js';
import { LeaderboardController } from './leaderboard.controller.js';
import { LeaderboardService } from './leaderboard.service.js';
import { Prediction } from './prediction.entity.js';
import { PredictionsController } from './predictions.controller.js';
import { PredictionsService } from './predictions.service.js';

/**
 * Scoring itself is a plain function (settle-predictions.ts) that the simulator
 * calls inside its ball transaction, so this module depends on the simulator
 * and not the other way round.
 */
@Module({
  imports: [TypeOrmModule.forFeature([Prediction]), MatchesModule, SimulatorModule, RealtimeModule],
  controllers: [PredictionsController, LeaderboardController],
  providers: [PredictionsService, LeaderboardService],
})
export class PredictionsModule {}
