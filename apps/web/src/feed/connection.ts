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

export interface FeedConnectionOptions {
  matchId: string
  /** Replay everything after this seq on the first connect (null: live only). */
  since: number | null
  onBall: (ball: BallMessage) => void
  onStatus: (status: ConnectionStatus) => void
  onError?: (message: string) => void
  /** Defaults to the real WebSocket on the page's own host. */
  createSocket?: (url: string) => SocketLike
}

/** ws(s)://<this host>/ws?... — same origin as the page (D-015). */
export function feedUrl(matchId: string, since: number | null): string {
  const scheme = location.protocol === 'https:' ? 'wss' : 'ws'
  const query = new URLSearchParams({ matchId })
  if (since !== null) query.set('since', String(since))
  return `${scheme}://${location.host}/ws?${query}`
}

/**
 * One live-feed connection, independent of React. Tracks the last seq it
 * received and drops anything at or below it.
 */
export class FeedConnection {
  private readonly options: FeedConnectionOptions
  private socket: SocketLike | null = null
  private lastSeq: number | null
  private stopped = false

  constructor(options: FeedConnectionOptions) {
    this.options = options
    this.lastSeq = options.since
  }

  start(): void {
    this.stopped = false
    this.connect()
  }

  stop(): void {
    this.stopped = true
    this.socket?.close(1000)
    this.socket = null
  }

  private connect(): void {
    const { matchId, createSocket, onStatus } = this.options
    onStatus('connecting')
    const url = feedUrl(matchId, this.lastSeq)
    const socket = createSocket ? createSocket(url) : (new WebSocket(url) as unknown as SocketLike)
    this.socket = socket
    socket.onopen = () => onStatus('live')
    socket.onmessage = (ev) => this.handleMessage(ev.data)
    socket.onclose = () => {
      if (this.socket !== socket || this.stopped) return
      this.socket = null
      onStatus('offline')
    }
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
    if (msg.type !== 'ball' || typeof msg.seq !== 'number') return
    if (this.lastSeq !== null && msg.seq <= this.lastSeq) return // duplicate
    this.lastSeq = msg.seq
    this.options.onBall(msg as BallMessage)
  }
}
