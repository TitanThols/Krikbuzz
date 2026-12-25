import { Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { WebSocket } from 'ws';
import { BallHistoryService } from '../matches/ball-history.service.js';
import { BallEvents, type CommittedBall } from '../simulator/ball-events.js';

/** A client whose unsent data passes this is too slow to keep up: disconnect it. */
export const MAX_BUFFERED_BYTES = 2 * 1024 * 1024;
/** Ping every 30 s; a client that hasn't answered the previous ping is dead. */
export const HEARTBEAT_MS = 30_000;
/** During replay, pause sending while this much is still unsent... */
export const REPLAY_HIGH_WATER_BYTES = 512 * 1024;
/** ...and give up on a client that stays stalled this long. */
const REPLAY_STALL_MS = 30_000;

/** One connected browser (or test client) watching one match. */
export interface FeedClient {
  socket: WebSocket;
  matchId: string;
  /** Highest seq sent to this client. Never send a seq at or below it. */
  lastSentSeq: number;
  /** Cleared on each ping, set again by the pong. */
  alive: boolean;
  /** True while stored balls are being replayed; live balls go to `buffer` meanwhile. */
  catchingUp: boolean;
  buffer: CommittedBall[];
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

  constructor(
    private readonly events: BallEvents,
    private readonly history: BallHistoryService,
  ) {}

  onModuleInit(): void {
    this.unsubscribe = this.events.subscribe((ball) => this.onBall(ball));
    this.heartbeat = setInterval(() => this.checkHeartbeats(), HEARTBEAT_MS);
    this.heartbeat.unref(); // never keep the process alive just for pings
  }

  onModuleDestroy(): void {
    this.unsubscribe?.();
    if (this.heartbeat) clearInterval(this.heartbeat);
  }

  /**
   * Adds a client. With `since` (already clamped to the match's latest seq by
   * the gateway) it first replays every stored ball after `since`, using the
   * race-free sequence from the brief (D-030):
   *   1. register the client in catching-up mode,
   *   2. from that moment buffer every live ball for it,
   *   3. query the stored balls after `since`,
   *   4. send them in order,
   *   5. send the buffered balls, skipping seqs already sent,
   *   6. switch to live.
   * Without `since` the client is live straight away (D-007).
   */
  async connect(socket: WebSocket, matchId: string, since: number | null): Promise<FeedClient> {
    // Steps 1-2: registered before the query starts, so no ball can fall between
    // "committed after the query's snapshot" and "published before we listened".
    const client: FeedClient = {
      socket,
      matchId,
      lastSentSeq: since ?? 0,
      alive: true,
      catchingUp: since !== null,
      buffer: [],
    };
    let watchers = this.byMatch.get(matchId);
    if (!watchers) this.byMatch.set(matchId, (watchers = new Set()));
    watchers.add(client);
    socket.on('pong', () => (client.alive = true));
    socket.once('close', () => this.remove(client));
    socket.on('error', (err) => this.logger.warn(`Socket error: ${err.message}`));
    if (since === null) return client;

    try {
      // Steps 3-4: stored balls in seq order, batch by batch.
      for await (const batch of this.history.after(matchId, since)) {
        for (const ball of batch) {
          if (!this.isConnected(client)) return client; // left mid-replay
          this.deliver(client, ball.seq, ball.message);
        }
        await this.waitForDrain(client);
      }
      // Steps 5-6: no `await` from here on, so no live ball can slip in between
      // draining the buffer and switching to live.
      for (const ball of client.buffer) this.deliver(client, ball.seq, ball.message);
      client.buffer = [];
      client.catchingUp = false;
    } catch (err) {
      this.logger.error(`Replay failed for a ${matchId} client`, err as Error);
      socket.close(1011, 'Replay failed');
      this.remove(client);
    }
    return client;
  }

  /**
   * A committed ball: send the same pre-serialised string to every watcher.
   * BallEvents calls this synchronously, in seq order.
   */
  onBall(ball: CommittedBall): void {
    const watchers = this.byMatch.get(ball.matchId);
    if (!watchers) return;
    for (const client of watchers) {
      if (client.catchingUp) client.buffer.push(ball);
      else this.deliver(client, ball.seq, ball.message);
    }
  }

  /** Terminates clients that missed the last ping, then pings everyone else. */
  /**
   * Sends a non-ball message (leaderboard, chat) to everyone watching a match.
   * Clients still replaying history are skipped: they load the same data over
   * HTTP when the page opens, and the next broadcast reaches them anyway.
   * Returns how many clients it was sent to.
   */
  broadcast(matchId: string, data: string): number {
    let sent = 0;
    for (const client of this.byMatch.get(matchId) ?? []) {
      if (!client.catchingUp && this.send(client, data)) sent += 1;
    }
    return sent;
  }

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

  private isConnected(client: FeedClient): boolean {
    return this.byMatch.get(client.matchId)?.has(client) === true;
  }

  /** Replay backpressure: let a slow client's socket drain before the next batch. */
  private async waitForDrain(client: FeedClient): Promise<void> {
    const started = Date.now();
    while (this.isConnected(client) && client.socket.bufferedAmount > REPLAY_HIGH_WATER_BYTES) {
      if (Date.now() - started > REPLAY_STALL_MS) return this.drop(client, 'stalled during replay');
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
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
