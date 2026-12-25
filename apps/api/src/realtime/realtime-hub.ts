import { Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { WebSocket } from 'ws';
import { BallEvents, type CommittedBall } from '../simulator/ball-events.js';

/** A client whose unsent data passes this is too slow to keep up: disconnect it. */
export const MAX_BUFFERED_BYTES = 2 * 1024 * 1024;
/** Ping every 30 s; a client that hasn't answered the previous ping is dead. */
export const HEARTBEAT_MS = 30_000;

/** One connected browser (or test client) watching one match. */
export interface FeedClient {
  socket: WebSocket;
  matchId: string;
  /** Highest seq sent to this client. Never send a seq at or below it. */
  lastSentSeq: number;
  /** Cleared on each ping, set again by the pong. */
  alive: boolean;
}

/**
 * Who is watching which match, and getting balls to them.
 * Knows nothing about Nest gateways or HTTP: the gateway validates the
 * connection and hands it over.
 */
@Injectable()
export class RealtimeHub implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(RealtimeHub.name);
  private readonly byMatch = new Map<string, Set<FeedClient>>();
  private unsubscribe: (() => void) | null = null;
  private heartbeat: NodeJS.Timeout | null = null;

  constructor(private readonly events: BallEvents) {}

  onModuleInit(): void {
    this.unsubscribe = this.events.subscribe((ball) => this.onBall(ball));
    this.heartbeat = setInterval(() => this.checkHeartbeats(), HEARTBEAT_MS);
    this.heartbeat.unref(); // never keep the process alive just for pings
  }

  onModuleDestroy(): void {
    this.unsubscribe?.();
    if (this.heartbeat) clearInterval(this.heartbeat);
  }

  connect(socket: WebSocket, matchId: string): FeedClient {
    const client: FeedClient = { socket, matchId, lastSentSeq: 0, alive: true };
    let watchers = this.byMatch.get(matchId);
    if (!watchers) this.byMatch.set(matchId, (watchers = new Set()));
    watchers.add(client);
    socket.on('pong', () => (client.alive = true));
    socket.once('close', () => this.remove(client));
    socket.on('error', (err) => this.logger.warn(`Socket error: ${err.message}`));
    return client;
  }

  /**
   * A committed ball: send the same pre-serialised string to every watcher.
   * BallEvents calls this synchronously, in seq order.
   */
  onBall(ball: CommittedBall): void {
    const watchers = this.byMatch.get(ball.matchId);
    if (!watchers) return;
    for (const client of watchers) this.deliver(client, ball.seq, ball.message);
  }

  /** Terminates clients that missed the last ping, then pings everyone else. */
  checkHeartbeats(): void {
    for (const watchers of this.byMatch.values()) {
      for (const client of watchers) {
        if (!client.alive) {
          this.drop(client, 'missed heartbeat');
          continue;
        }
        client.alive = false;
        if (client.socket.readyState === WebSocket.OPEN) client.socket.ping();
      }
    }
  }

  clientCount(matchId?: string): number {
    if (matchId) return this.byMatch.get(matchId)?.size ?? 0;
    let total = 0;
    for (const watchers of this.byMatch.values()) total += watchers.size;
    return total;
  }

  private deliver(client: FeedClient, seq: number, message: string): void {
    if (seq <= client.lastSentSeq) return; // already sent: no duplicates, no going backwards
    if (this.send(client, message)) client.lastSentSeq = seq;
  }

  private send(client: FeedClient, data: string): boolean {
    const { socket } = client;
    if (socket.readyState !== WebSocket.OPEN) return false;
    // A slow or stalled client would otherwise make the server buffer balls
    // for it without limit. It can reconnect with `since` and replay.
    if (socket.bufferedAmount > MAX_BUFFERED_BYTES) {
      this.drop(client, `send buffer over ${MAX_BUFFERED_BYTES} bytes`);
      return false;
    }
    socket.send(data);
    return true;
  }

  private drop(client: FeedClient, why: string): void {
    this.logger.warn(`Disconnecting a ${client.matchId} client: ${why}`);
    client.socket.terminate();
    this.remove(client);
  }

  private remove(client: FeedClient): void {
    const watchers = this.byMatch.get(client.matchId);
    watchers?.delete(client);
    if (watchers?.size === 0) this.byMatch.delete(client.matchId);
  }
}
