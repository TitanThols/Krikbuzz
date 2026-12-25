import { Injectable, Logger } from '@nestjs/common';
import type { WebSocket } from 'ws';

/** One connected browser (or test client) watching one match. */
export interface FeedClient {
  socket: WebSocket;
  matchId: string;
}

/**
 * Keeps track of who is watching which match. Knows nothing about Nest
 * gateways or HTTP: the gateway validates the connection and hands it over.
 */
@Injectable()
export class RealtimeHub {
  private readonly logger = new Logger(RealtimeHub.name);
  private readonly byMatch = new Map<string, Set<FeedClient>>();

  connect(socket: WebSocket, matchId: string): FeedClient {
    const client: FeedClient = { socket, matchId };
    let watchers = this.byMatch.get(matchId);
    if (!watchers) this.byMatch.set(matchId, (watchers = new Set()));
    watchers.add(client);
    socket.once('close', () => this.remove(client));
    socket.on('error', (err) => this.logger.warn(`Socket error: ${err.message}`));
    return client;
  }

  clientCount(matchId?: string): number {
    if (matchId) return this.byMatch.get(matchId)?.size ?? 0;
    let total = 0;
    for (const watchers of this.byMatch.values()) total += watchers.size;
    return total;
  }

  private remove(client: FeedClient): void {
    const watchers = this.byMatch.get(client.matchId);
    watchers?.delete(client);
    if (watchers?.size === 0) this.byMatch.delete(client.matchId);
  }
}
