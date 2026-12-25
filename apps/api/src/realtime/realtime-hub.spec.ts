import type { BallHistoryService } from '../matches/ball-history.service.js';
import { BallEvents } from '../simulator/ball-events.js';
import { ballMessage, FakeSocket } from './fake-socket.test-helpers.js';
import { MAX_BUFFERED_BYTES, RealtimeHub } from './realtime-hub.js';

// Live-only clients never read history.
const emptyHistory = {
  // oxlint-disable-next-line require-yield
  async *after() {},
} as unknown as BallHistoryService;

describe('RealtimeHub broadcasting', () => {
  let events: BallEvents;
  let hub: RealtimeHub;

  beforeEach(() => {
    events = new BallEvents();
    hub = new RealtimeHub(events, emptyHistory);
    hub.onModuleInit();
  });

  afterEach(() => hub.onModuleDestroy());

  it('sends each committed ball to every watcher of that match, in order', () => {
    const a = new FakeSocket();
    const b = new FakeSocket();
    const other = new FakeSocket();
    void hub.connect(a.asWebSocket(), 'demo', null);
    void hub.connect(b.asWebSocket(), 'demo', null);
    void hub.connect(other.asWebSocket(), 'another', null);

    for (const seq of [1, 2, 3]) events.publish(ballMessage(seq));

    expect(a.seqs).toEqual([1, 2, 3]);
    expect(b.seqs).toEqual([1, 2, 3]);
    expect(other.sent).toEqual([]);
  });

  it('sends the very same string to everyone (serialised once)', () => {
    const a = new FakeSocket();
    const b = new FakeSocket();
    void hub.connect(a.asWebSocket(), 'demo', null);
    void hub.connect(b.asWebSocket(), 'demo', null);
    const ball = ballMessage(1);
    events.publish(ball);
    expect(a.sent[0]).toBe(ball.message);
    expect(b.sent[0]).toBe(ball.message);
  });

  it('broadcasts other messages to live watchers of that match only, without touching seq tracking', () => {
    const a = new FakeSocket();
    const other = new FakeSocket();
    void hub.connect(a.asWebSocket(), 'demo', null);
    void hub.connect(other.asWebSocket(), 'another', null);
    events.publish(ballMessage(1));

    expect(hub.broadcast('demo', '{"type":"leaderboard"}')).toBe(1);
    events.publish(ballMessage(2));

    expect(a.sent).toEqual([ballMessage(1).message, '{"type":"leaderboard"}', ballMessage(2).message]);
    expect(other.sent).toEqual([]);
  });

  it('never sends a seq twice or goes backwards', () => {
    const a = new FakeSocket();
    void hub.connect(a.asWebSocket(), 'demo', null);
    for (const seq of [1, 2, 2, 1, 3]) events.publish(ballMessage(seq));
    expect(a.seqs).toEqual([1, 2, 3]);
  });

  it('disconnects a client whose send buffer is too large; others still get the ball', () => {
    const slow = new FakeSocket();
    const fast = new FakeSocket();
    void hub.connect(slow.asWebSocket(), 'demo', null);
    void hub.connect(fast.asWebSocket(), 'demo', null);
    slow.bufferedAmount = MAX_BUFFERED_BYTES + 1;

    events.publish(ballMessage(1));

    expect(slow.terminated).toBe(true);
    expect(slow.sent).toEqual([]);
    expect(fast.seqs).toEqual([1]);
    expect(hub.clientCount('demo')).toBe(1);
  });

  it('removes a client when its socket closes', () => {
    const a = new FakeSocket();
    void hub.connect(a.asWebSocket(), 'demo', null);
    a.close();
    expect(hub.clientCount()).toBe(0);
    events.publish(ballMessage(1));
    expect(a.sent).toEqual([]);
  });

  describe('heartbeat', () => {
    it('pings live clients and keeps those that answer', () => {
      const a = new FakeSocket();
      void hub.connect(a.asWebSocket(), 'demo', null);
      hub.checkHeartbeats();
      expect(a.pings).toBe(1);
      a.emit('pong');
      hub.checkHeartbeats();
      expect(a.terminated).toBe(false);
      expect(a.pings).toBe(2);
    });

    it('terminates and forgets a client that missed a ping', () => {
      const dead = new FakeSocket();
      void hub.connect(dead.asWebSocket(), 'demo', null);
      hub.checkHeartbeats(); // ping, no pong comes back
      hub.checkHeartbeats();
      expect(dead.terminated).toBe(true);
      expect(hub.clientCount()).toBe(0);
    });
  });
});
