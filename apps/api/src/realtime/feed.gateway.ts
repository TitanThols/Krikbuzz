import type { IncomingMessage } from 'node:http';
import { Logger } from '@nestjs/common';
import { type OnGatewayConnection, WebSocketGateway } from '@nestjs/websockets';
import type { WebSocket } from 'ws';
import { MatchesService } from '../matches/matches.service.js';
import { parseConnectionParams } from './connection-params.js';
import { RealtimeHub } from './realtime-hub.js';

/** RFC 6455 close code 1008: "policy violation" (bad or unknown parameters). */
export const CLOSE_POLICY_VIOLATION = 1008;

/**
 * `WS /ws?matchId=<id>&since=<seq>`: the public live feed (no token, by contract).
 * Native WebSockets via @nestjs/platform-ws; clients never need to send anything.
 */
@WebSocketGateway({ path: '/ws' })
export class FeedGateway implements OnGatewayConnection<WebSocket> {
  private readonly logger = new Logger(FeedGateway.name);

  constructor(
    private readonly hub: RealtimeHub,
    private readonly matches: MatchesService,
  ) {}

  async handleConnection(socket: WebSocket, request: IncomingMessage): Promise<void> {
    const params = parseConnectionParams(request.url);
    if (!params.ok) return reject(socket, params.error);
    let lastSeq: number | null;
    try {
      lastSeq = await this.matches.lastSeq(params.matchId);
    } catch (err) {
      this.logger.error('Match lookup failed', err as Error);
      return socket.close(1011, 'Server error');
    }
    if (lastSeq === null) return reject(socket, `Unknown match: ${params.matchId}`);

    // A since beyond the latest ball (a stale client, an old run) means
    // "nothing to replay": live from here (D-007). Clamping also keeps the
    // hub's "already sent" floor from swallowing the next real balls.
    const since = params.since === null ? null : Math.min(params.since, lastSeq);
    await this.hub.connect(socket, params.matchId, since);
  }
}

/** Tell the client why in a message (close reasons are easy to miss), then close. */
function reject(socket: WebSocket, message: string): void {
  socket.send(JSON.stringify({ type: 'error', message }));
  socket.close(CLOSE_POLICY_VIOLATION, message);
}
