import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { SimulatorModule } from '../simulator/simulator.module.js';
import { Ball } from './ball.entity.js';
import { BallHistoryService } from './ball-history.service.js';
import { Match } from './match.entity.js';
import { MatchesController } from './matches.controller.js';
import { MatchesService } from './matches.service.js';

@Module({
  imports: [TypeOrmModule.forFeature([Match, Ball]), SimulatorModule],
  controllers: [MatchesController],
  providers: [MatchesService, BallHistoryService],
  exports: [MatchesService, BallHistoryService],
})
export class MatchesModule {}
