import { Module } from '@nestjs/common';

/**
 * Root module. Feature modules (health, auth, matches, realtime, ...) are
 * added to `imports` as they are built.
 */
@Module({
  imports: [],
})
export class AppModule {}
