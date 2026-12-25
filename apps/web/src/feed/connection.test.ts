import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { BallMessage } from '../api/types.ts'
import {
  BACKOFF_MAX_MS,
  type ConnectionStatus,
  FeedConnection,
  reconnectDelay,
  type SocketLike,
  STALL_MS,
} from './connection.ts'

class FakeSocket implements SocketLike {
  onopen: SocketLike['onopen'] = null
  onmessage: SocketLike['onmessage'] = null
  onclose: SocketLike['onclose'] = null
  onerror: SocketLike['onerror'] = null
  closedWith: number | null = null
  readonly url: string
  constructor(url: string) {
    this.url = url
  }
  open() {
    this.onopen?.({})
  }
  ball(seq: number) {
    this.onmessage?.({ data: JSON.stringify({ type: 'ball', seq }) })
  }
  drop(code = 1006) {
    this.onclose?.({ code })
  }
  close(code?: number) {
    this.closedWith = code ?? 1000
  }
}

describe('reconnectDelay', () => {
  it('doubles from about 0.5 s and is capped', () => {
    const mid = () => 0.5 // halfway through the jitter range
    expect([0, 1, 2, 3].map((a) => reconnectDelay(a, mid))).toEqual([375, 750, 1500, 3000])
    expect(reconnectDelay(20, mid)).toBe(BACKOFF_MAX_MS * 0.75)
  })

  it('jitters between half and all of the exponential delay', () => {
    expect(reconnectDelay(3, () => 0)).toBe(2000)
    expect(reconnectDelay(3, () => 1)).toBe(4000)
  })
})

describe('FeedConnection', () => {
  let sockets: FakeSocket[]
  let statuses: ConnectionStatus[]
  let seqs: number[]
  let events: string[]
  let online: boolean

  const create = (since: number | null = 10) => {
    const connection = new FeedConnection({
      matchId: 'demo',
      since,
      baseUrl: 'ws://test',
      random: () => 0.5,
      isOnline: () => online,
      onBall: (ball: BallMessage) => seqs.push(ball.seq),
      onEvent: (event) => events.push(event.type),
      onStatus: (s) => statuses.push(s),
      createSocket: (url) => {
        const socket = new FakeSocket(url)
        sockets.push(socket)
        return socket
      },
    })
    connection.start()
    return connection
  }
  const latest = () => sockets[sockets.length - 1]

  beforeEach(() => {
    vi.useFakeTimers()
    sockets = []
    statuses = []
    seqs = []
    events = []
    online = true
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('connects with since and goes live', () => {
    create(10)
    expect(latest().url).toBe('ws://test/ws?matchId=demo&since=10')
    latest().open()
    expect(statuses).toEqual(['connecting', 'live'])
  })

  it('hands other message types to onEvent without touching the ball seq', () => {
    create(10)
    latest().open()
    latest().ball(11)
    latest().onmessage?.({ data: JSON.stringify({ type: 'leaderboard', afterSeq: 11, leaderboard: [] }) })
    latest().onmessage?.({ data: JSON.stringify({ noType: true }) })
    latest().ball(12)
    expect(events).toEqual(['leaderboard'])
    expect(seqs).toEqual([11, 12])
  })

  it('ignores duplicate seqs', () => {
    create(10)
    latest().open()
    for (const seq of [11, 12, 12, 11, 13]) latest().ball(seq)
    expect(seqs).toEqual([11, 12, 13])
  })

  it('reconnects after a drop with since = the last seq received, with backoff', () => {
    create(10)
    latest().open()
    latest().ball(11)
    latest().ball(12)
    latest().drop()
    expect(statuses.at(-1)).toBe('reconnecting')

    vi.advanceTimersByTime(374)
    expect(sockets).toHaveLength(1) // still waiting (first delay is 375 ms here)
    vi.advanceTimersByTime(1)
    expect(sockets).toHaveLength(2)
    expect(latest().url).toBe('ws://test/ws?matchId=demo&since=12')

    latest().drop() // fails again: the next wait is longer
    vi.advanceTimersByTime(749)
    expect(sockets).toHaveLength(2)
    vi.advanceTimersByTime(1)
    expect(sockets).toHaveLength(3)
  })

  it('resets the backoff once a connection opens', () => {
    create(10)
    latest().drop()
    vi.advanceTimersByTime(375)
    latest().drop()
    vi.advanceTimersByTime(750)
    latest().open() // success
    latest().drop()
    vi.advanceTimersByTime(375) // back to the first, short delay
    expect(sockets).toHaveLength(4)
  })

  it('does not retry after the server rejects the parameters (1008)', () => {
    create(10)
    latest().drop(1008)
    vi.advanceTimersByTime(60_000)
    expect(sockets).toHaveLength(1)
    expect(statuses.at(-1)).toBe('offline')
  })

  it('shows offline while the browser is offline and reconnects as soon as it is back', () => {
    const connection = create(10)
    latest().open()
    online = false
    connection.handleOffline()
    latest().drop()
    expect(statuses.at(-1)).toBe('offline')

    online = true
    connection.handleOnline() // no need to wait for the backoff timer
    expect(sockets).toHaveLength(2)
  })

  it('treats a silent connection as dead and reconnects', () => {
    create(10)
    latest().open()
    latest().ball(11)
    vi.advanceTimersByTime(STALL_MS - 1)
    expect(sockets).toHaveLength(1)
    vi.advanceTimersByTime(1)
    expect(sockets[0].closedWith).toBe(4000)
    vi.advanceTimersByTime(375)
    expect(latest().url).toBe('ws://test/ws?matchId=demo&since=11')
  })

  it('stays down after stop()', () => {
    const connection = create(10)
    latest().open()
    connection.stop()
    latest().drop()
    vi.advanceTimersByTime(60_000)
    expect(sockets).toHaveLength(1)
    expect(sockets[0].closedWith).toBe(1000)
  })
})
