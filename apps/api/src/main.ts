import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule);

  // Every REST route lives under /api (the contract paths all start with it).
  // The WebSocket endpoint (/ws) and the built web app are mounted outside it later.
  app.setGlobalPrefix('api');

  // Run onModuleDestroy / onApplicationShutdown hooks on SIGTERM, so later the
  // simulator can release its advisory lock and sockets can close cleanly
  // when Render stops the old instance during a deploy.
  app.enableShutdownHooks();

  const port = Number(process.env.PORT ?? 3000);
  await app.listen(port);
  Logger.log(`Krikbuzz API listening on http://localhost:${port}/api`, 'Bootstrap');
}

await bootstrap();
