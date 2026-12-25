import type { BallHistoryService, StoredBallMessage } from '../matches/ball-history.service.js';
import { BallEvents } from '../simulator/ball-events.js';
import { ballMessage, FakeSocket } from './fake-socket.test-helpers.js';
import { RealtimeHub } from './realtime-hub.js';

/** A controllable deferred promise. */
function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>((r) => (resolve = r));
  return { promise, resolve };
}

const stored = (seqs: number[]): StoredBallMessage[] =>
  seqs.map((seq) => ({ seq, message: ballMessage(seq).message }));

/**
 * Fake history whose query "runs" until the test releases it, so a test can
 * publish live balls at an exact moment of the replay.
 */
class GatedHistory {
  readonly queryStarted = deferred();
  readonly release = deferred();
  /** Pauses between batches too: batchGates[i] is awaited before batch i+1. */
  readonly batchGates: ReturnType<typeof deferred>[] = [];
  fail = false;

  constructor(private readonly batches: number[][]) {}

  async *after(_matchId: string, since: number): AsyncGenerator<StoredBallMessage[]> {
    this.queryStarted.resolve();
    await this.release.promise;
    if (this.fail) throw new Error('connection reset');
    for (const [i, batch] of this.batches.entries()) {
      if (i > 0 && this.batchGates[i - 1]) await this.batchGates[i - 1].promise;
      yield stored(batch.filter((seq) => seq > since));
    }
  }

  asService(): BallHistoryService {
    return this as unknown as BallHistoryService;
  }
}

describe('RealtimeHub replay race conditions', () => {
  let events: BallEvents;

  beforeEach(() => {
    events = new BallEvents();
  });

  function setup(batches: number[][]) {
    const history = new GatedHistory(batches);
    const hub = new RealtimeHub(events, history.asService());
    hub.onModuleInit();
    return { history, hub };
  }

  it('buffers a ball that arrives while the replay query runs and sends it after the replay', async () => {
    const { history, hub } = setup([[1, 2, 3, 4, 5]]);
    const socket = new FakeSocket();
    const connected = hub.connect(socket.asWebSocket(), 'demo', 2);

    await history.queryStarted.promise;
    events.publish(ballMessage(6)); // committed after the query's snapshot
    events.publish(ballMessage(7));
    expect(socket.sent).toEqual([]); // nothing jumps ahead of the replay

    history.release.resolve();
    await connected;
    expect(socket.seqs).toEqual([3, 4, 5, 6, 7]);

    events.publish(ballMessage(8)); // now live
    expect(socket.seqs).toEqual([3, 4, 5, 6, 7, 8]);
    hub.onModuleDestroy();
  });

  it('sends a ball once when it is both in the query result and in the buffer', async () => {
    // Ball 6 committed before the snapshot (so the query returns it) but was
    // published just after the client registered (so it was buffered too).
    const { history, hub } = setup([[1, 2, 3, 4, 5, 6]]);
    const socket = new FakeSocket();
    const connected = hub.connect(socket.asWebSocket(), 'demo', 2);

    await history.queryStarted.promise;
    events.publish(ballMessage(6));
    events.publish(ballMessage(7));
    history.release.resolve();
    await connected;

    expect(socket.seqs).toEqual([3, 4, 5, 6, 7]);
    hub.onModuleDestroy();
  });

  it('keeps order when live balls arrive between replay batches', async () => {
    const { history, hub } = setup([[3, 4], [5, 6]]);
    history.batchGates.push(deferred());
    const socket = new FakeSocket();
    const connected = hub.connect(socket.asWebSocket(), 'demo', 2);

    history.release.resolve();
    await vi.waitFor(() => expect(socket.seqs).toEqual([3, 4]));
    events.publish(ballMessage(7)); // between batch 1 and batch 2
    history.batchGates[0].resolve();
    await connected;

    expect(socket.seqs).toEqual([3, 4, 5, 6, 7]);
    hub.onModuleDestroy();
  });

  it('gives a live client the ball at once while another client is still catching up', async () => {
    const { history, hub } = setup([[1, 2, 3]]);
    const live = new FakeSocket();
    const replaying = new FakeSocket();
    await hub.connect(live.asWebSocket(), 'demo', null);
    const connected = hub.connect(replaying.asWebSocket(), 'demo', 0);

    await history.queryStarted.promise;
    events.publish(ballMessage(4));
    expect(live.seqs).toEqual([4]);
    expect(replaying.seqs).toEqual([]);

    history.release.resolve();
    await connected;
    expect(replaying.seqs).toEqual([1, 2, 3, 4]);
    hub.onModuleDestroy();
  });

  it('stops quietly if the client disconnects during the replay', async () => {
    const { history, hub } = setup([[1, 2, 3]]);
    const socket = new FakeSocket();
    const connected = hub.connect(socket.asWebSocket(), 'demo', 0);
    await history.queryStarted.promise;
    socket.close();
    history.release.resolve();
    await connected;

    expect(socket.sent).toEqual([]);
    expect(hub.clientCount()).toBe(0);
    hub.onModuleDestroy();
  });

  it('closes with 1011 and forgets the client if the replay query fails', async () => {
    const { history, hub } = setup([[1, 2, 3]]);
    history.fail = true;
    const socket = new FakeSocket();
    const closes: number[] = [];
    socket.on('close', (code: number) => closes.push(code));
    const connected = hub.connect(socket.asWebSocket(), 'demo', 0);
    history.release.resolve();
    await connected;

    expect(closes).toEqual([1011]);
    expect(hub.clientCount()).toBe(0);
    hub.onModuleDestroy();
  });
});
