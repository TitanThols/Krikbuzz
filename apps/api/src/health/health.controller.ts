import { Controller, Get } from '@nestjs/common';

export interface HealthResponse {
  status: 'ok';
}

/**
 * Liveness probe: answers as long as the process can serve HTTP.
 * Deliberately does not check the database: if Postgres blips, Render should
 * not restart a healthy process (and kill every open WebSocket) because of it.
 */
@Controller('health')
export class HealthController {
  @Get()
  check(): HealthResponse {
    return { status: 'ok' };
  }
}
