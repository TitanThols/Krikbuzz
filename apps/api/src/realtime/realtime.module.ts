import { Module } from '@nestjs/common';
import { MatchesModule } from '../matches/matches.module.js';
import { SimulatorModule } from '../simulator/simulator.module.js';
import { FeedGateway } from './feed.gateway.js';
import { RealtimeHub } from './realtime-hub.js';

@Module({
  imports: [MatchesModule, SimulatorModule],
  providers: [FeedGateway, RealtimeHub],
  exports: [RealtimeHub],
})
export class RealtimeModule {}
