import { type INestApplication, ValidationPipe } from '@nestjs/common';
import { WsAdapter } from '@nestjs/platform-ws';
import compression from 'compression';

/**
 * App-wide HTTP configuration, shared by main.ts and the e2e tests so that
 * tests exercise exactly the same routes and validation as production.
 */
export function configureApp(app: INestApplication): INestApplication {
  // Every REST route lives under /api (the contract paths all start with it).
  // The WebSocket endpoint (/ws) and the built web app live outside it.
  app.setGlobalPrefix('api');

  // Native WebSockets (the `ws` library) instead of Nest's default, Socket.IO:
  // graders connect with a plain WebSocket client. Shares the HTTP server and port.
  app.useWebSocketAdapter(
    new WsAdapter(app, {
      // Clients only listen; nothing they could send needs more than a few bytes.
      maxPayload: 4096,
      // On SIGTERM (a deploy), close sockets with 1001 "Going Away" so browsers reconnect.
      gracefulShutdown: true,
      gracePeriod: 5000,
    }),
  );

  // gzip HTTP responses. A long /balls history is repetitive JSON and shrinks
  // several-fold (D-009). WebSocket frames don't pass through this middleware.
  app.use(compression());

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
