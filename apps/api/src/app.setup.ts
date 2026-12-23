import type { INestApplication } from '@nestjs/common';

/**
 * App-wide HTTP configuration, shared by main.ts and the e2e tests so that
 * tests exercise exactly the same routes as production (e.g. the /api prefix).
 */
export function configureApp(app: INestApplication): INestApplication {
  // Every REST route lives under /api (the contract paths all start with it).
  // The WebSocket endpoint (/ws) and the built web app are mounted outside it later.
  app.setGlobalPrefix('api');
  return app;
}
