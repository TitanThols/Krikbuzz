import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module.js';
import { configureApp } from './app.setup.js';
import { serveWebApp } from './web-app.js';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  configureApp(app);
  serveWebApp(app);

  // Run onModuleDestroy / onApplicationShutdown hooks on SIGTERM, so later the
  // simulator can release its advisory lock and sockets can close cleanly
  // when Render stops the old instance during a deploy.
  app.enableShutdownHooks();

  const port = Number(process.env.PORT ?? 3000);
  await app.listen(port);
  Logger.log(`Krikbuzz API listening on http://localhost:${port}/api`, 'Bootstrap');
}

await bootstrap();
