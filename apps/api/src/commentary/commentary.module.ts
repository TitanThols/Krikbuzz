import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { MatchesModule } from '../matches/matches.module.js';
import { RealtimeModule } from '../realtime/realtime.module.js';
import { SimulatorModule } from '../simulator/simulator.module.js';
import { BallCommentary } from './ball-commentary.entity.js';
import { CommentaryController } from './commentary.controller.js';
import { CommentaryService } from './commentary.service.js';

@Module({
  imports: [TypeOrmModule.forFeature([BallCommentary]), MatchesModule, SimulatorModule, RealtimeModule],
  controllers: [CommentaryController],
  providers: [CommentaryService],
  exports: [CommentaryService],
})
export class CommentaryModule {}
