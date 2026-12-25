import { Module } from '@nestjs/common';
import { BallEvents } from './ball-events.js';
import { SimulatorService } from './simulator.service.js';

@Module({
  providers: [SimulatorService, BallEvents],
  exports: [SimulatorService, BallEvents],
})
export class SimulatorModule {}
