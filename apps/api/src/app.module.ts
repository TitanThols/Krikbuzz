import { Module } from '@nestjs/common';
import { HealthModule } from './health/health.module.js';

/**
 * Root module. Feature modules (auth, matches, realtime, ...) are added to
 * `imports` as they are built.
 */
@Module({
  imports: [HealthModule],
})
export class AppModule {}
