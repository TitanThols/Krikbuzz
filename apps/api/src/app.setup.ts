import { type INestApplication, ValidationPipe } from '@nestjs/common';

/**
 * App-wide HTTP configuration, shared by main.ts and the e2e tests so that
 * tests exercise exactly the same routes and validation as production.
 */
export function configureApp(app: INestApplication): INestApplication {
  // Every REST route lives under /api (the contract paths all start with it).
  // The WebSocket endpoint (/ws) and the built web app are mounted outside it later.
  app.setGlobalPrefix('api');

  app.useGlobalPipes(
    new ValidationPipe({
      // Turn the JSON body into the DTO class (runs @Transform, enables validation).
      transform: true,
      // Strip properties the DTO doesn't declare...
      whitelist: true,
      // ...but don't reject them: signup must ignore a smuggled "role" and still
      // succeed as a fan, not fail with 400.
      forbidNonWhitelisted: false,
    }),
  );

  return app;
}
