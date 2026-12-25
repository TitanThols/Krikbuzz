import type { BallMessage } from '../api/types.ts'

export type ConnectionStatus = 'connecting' | 'live' | 'reconnecting' | 'offline'

/** The subset of the browser WebSocket we use (lets tests pass a fake). */
export interface SocketLike {
  onopen: ((ev: unknown) => void) | null
  onmessage: ((ev: { data: unknown }) => void) | null
  onclose: ((ev: { code: number }) => void) | null
  onerror: ((ev: unknown) => void) | null
  close(code?: number): void
}

/** First retry after about 0.5 s, doubling up to 15 s. */
export const BACKOFF_BASE_MS = 500
export const BACKOFF_MAX_MS = 15_000
/** The demo bowls every 2.5 s: this much silence means the connection is dead. */
export const STALL_MS = 15_000
/** RFC 6455 "policy violation": the server rejected our parameters. Retrying won't help. */
const CLOSE_POLICY_VIOLATION = 1008

/**
 * Delay before reconnect attempt `attempt` (0, 1, 2, …): exponential backoff with
 * "equal jitter" (half fixed, half random). The randomness spreads out thousands of
 * browsers that all lost the connection at the same moment, e.g. during a deploy,
 * so they don't hit the new server together.
 */
export function reconnectDelay(attempt: number, random: () => number = Math.random): number {
  const exp = Math.min(BACKOFF_MAX_MS, BACKOFF_BASE_MS * 2 ** attempt)
  return Math.round(exp / 2 + random() * (exp / 2))
}

/** A non-ball message: only `type` is known here; the receiver checks the rest. */
export interface FeedEvent {
  type: string
  [key: string]: unknown
}

export interface FeedConnectionOptions {
  matchId: string
  /** Replay everything after this seq on the first connect (null: live only). */
  since: number | null
  onBall: (ball: BallMessage) => void
  /** Any other message the server pushes on the same socket (leaderboard, chat). */
  onEvent?: (event: FeedEvent) => void
  onStatus: (status: ConnectionStatus) => void
  onError?: (message: string) => void
  /** Defaults to the real WebSocket. */
  createSocket?: (url: string) => SocketLike
  /** Defaults to ws(s)://<this page's host>. */
  baseUrl?: string
  random?: () => number
  isOnline?: () => boolean
}

function defaultBaseUrl(): string {
  return `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}`
}

/** <base>/ws?matchId=…&since=… — same origin as the page (D-015). */
export function feedUrl(matchId: string, since: number | null, base = defaultBaseUrl()): string {
  const query = new URLSearchParams({ matchId })
  if (since !== null) query.set('since', String(since))
  return `${base}/ws?${query}`
}

/**
 * The live-feed connection, independent of React:
 * - remembers the last seq received and reconnects with `since=<lastSeq>`,
 *   so nothing is missed; drops any seq at or below it, so nothing is doubled;
 * - retries with exponential backoff and jitter, immediately when the browser
 *   comes back online, and never after a 1008 rejection;
 * - treats 15 s without a message as a dead connection.
 */
export class FeedConnection {
  private readonly options: FeedConnectionOptions
  private socket: SocketLike | null = null
  private lastSeq: number | null
  private attempt = 0
  private retryTimer: ReturnType<typeof setTimeout> | null = null
  private stallTimer: ReturnType<typeof setTimeout> | null = null
  private stopped = false

  constructor(options: FeedConnectionOptions) {
    this.options = options
    this.lastSeq = options.since
  }

  start(): void {
    this.stopped = false
    if (typeof window !== 'undefined') {
      window.addEventListener('online', this.handleOnline)
      window.addEventListener('offline', this.handleOffline)
    }
    this.connect()
  }

  stop(): void {
    this.stopped = true
    if (typeof window !== 'undefined') {
      window.removeEventListener('online', this.handleOnline)
      window.removeEventListener('offline', this.handleOffline)
    }
    this.clearTimers()
    const socket = this.socket
    this.socket = null
    socket?.close(1000)
  }

  /** The browser says the network is back: reconnect now instead of waiting. */
  readonly handleOnline = (): void => {
    if (this.stopped || this.socket) return
    this.attempt = 0
    this.connect()
  }

  readonly handleOffline = (): void => {
    if (this.stopped) return
    this.options.onStatus('offline')
  }

  private isOnline(): boolean {
    if (this.options.isOnline) return this.options.isOnline()
    return typeof navigator === 'undefined' || navigator.onLine !== false
  }

  private connect(): void {
    this.clearTimers()
    const { matchId, createSocket, baseUrl, onStatus } = this.options
    onStatus(this.attempt === 0 ? 'connecting' : 'reconnecting')
    // `since` is whatever we have received so far: the server replays the gap.
    const url = feedUrl(matchId, this.lastSeq, baseUrl)
    const socket = createSocket ? createSocket(url) : (new WebSocket(url) as unknown as SocketLike)
    this.socket = socket

    socket.onopen = () => {
      if (this.socket !== socket) return
      this.attempt = 0
      onStatus('live')
      this.armStallTimer()
    }
    socket.onmessage = (ev) => {
      if (this.socket !== socket) return
      this.armStallTimer()
      this.handleMessage(ev.data)
    }
    socket.onclose = (ev) => {
      if (this.socket !== socket || this.stopped) return
      this.socket = null
      this.clearTimers()
      if (ev.code === CLOSE_POLICY_VIOLATION) {
        onStatus('offline') // the error message explains why; retrying won't help
        return
      }
      this.scheduleReconnect()
    }
    socket.onerror = () => {
      // Always followed by a close event, which does the retrying.
    }
  }

  private scheduleReconnect(): void {
    this.options.onStatus(this.isOnline() ? 'reconnecting' : 'offline')
    const delay = reconnectDelay(this.attempt, this.options.random)
    this.attempt += 1
    this.retryTimer = setTimeout(() => {
      this.retryTimer = null
      if (!this.stopped) this.connect()
    }, delay)
  }

  /** No message for STALL_MS: close our end and go through the normal retry path. */
  private armStallTimer(): void {
    if (this.stallTimer) clearTimeout(this.stallTimer)
    this.stallTimer = setTimeout(() => {
      const socket = this.socket
      if (!socket || this.stopped) return
      this.socket = null
      socket.close(4000)
      this.scheduleReconnect()
    }, STALL_MS)
  }

  private clearTimers(): void {
    if (this.retryTimer) clearTimeout(this.retryTimer)
    if (this.stallTimer) clearTimeout(this.stallTimer)
    this.retryTimer = null
    this.stallTimer = null
  }

  private handleMessage(data: unknown): void {
    let msg: { type?: string; seq?: number; message?: string }
    try {
      msg = JSON.parse(String(data)) as typeof msg
    } catch {
      return // not JSON: ignore rather than crash the page
    }
    if (msg.type === 'error') {
      this.options.onError?.(msg.message ?? 'The live feed refused the connection')
      return
    }
    if (msg.type !== 'ball') {
      if (typeof msg.type === 'string') this.options.onEvent?.(msg as FeedEvent)
      return
    }
    if (typeof msg.seq !== 'number') return
    if (this.lastSeq !== null && msg.seq <= this.lastSeq) return // duplicate: ignore
    this.lastSeq = msg.seq
    this.options.onBall(msg as BallMessage)
  }
}
