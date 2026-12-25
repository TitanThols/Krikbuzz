import type { INestApplication } from '@nestjs/common';
import type { App } from 'supertest/types.js';
import { BallHistoryService, type StoredBallMessage } from '../src/matches/ball-history.service.js';
import { SimulatorService } from '../src/simulator/simulator.service.js';
import { createTestApp, resetDatabase } from './helpers/test-app.js';
import { listen, TestFeedClient } from './helpers/ws-client.js';

/**
 * The replay race against the real database and simulator: a real ball is
 * committed and broadcast while a reconnecting client's replay is in progress.
 */
describe('WS replay race conditions (integration)', () => {
  let app: INestApplication<App>;
  let simulator: SimulatorService;
  let history: BallHistoryService;
  let baseUrl: string;
  let original: BallHistoryService['after'];

  beforeAll(async () => {
    app = await createTestApp();
    simulator = app.get(SimulatorService);
    history = app.get(BallHistoryService);
    original = history.after.bind(history);
    baseUrl = await listen(app);
  });

  beforeEach(async () => {
    await resetDatabase(app);
    await simulator.ensureDemoMatch();
    for (let i = 0; i < 5; i++) await simulator.bowlNext();
  });

  afterEach(() => vi.restoreAllMocks());

  afterAll(async () => {
    await app.close();
  });

  const replayWith = (impl: (...args: Parameters<BallHistoryService['after']>) => AsyncGenerator<StoredBallMessage[]>) =>
    vi.spyOn(history, 'after').mockImplementation(impl);

  it('a ball committed after the replay query ran is buffered and sent once, in order', async () => {
    replayWith(async function* (matchId, since, size) {
      const batches = original(matchId, since, size);
      const first = await batches.next(); // the query has run: its snapshot ends at seq 5
      await simulator.bowlNext(); // seq 6 commits and is broadcast mid-replay
      await simulator.bowlNext(); // seq 7 too
      if (!first.done) yield first.value;
      yield* batches;
    });
    const client = await TestFeedClient.open(`${baseUrl}/ws?matchId=demo&since=2`);
    await client.waitFor((c) => c.seqs.length >= 5);
    await simulator.bowlNext(); // and live delivery carries on afterwards
    await client.waitFor((c) => c.seqs.length >= 6);
    expect(client.seqs).toEqual([3, 4, 5, 6, 7, 8]);
    client.close();
  });

  it('a ball broadcast after registration but committed before the query is not duplicated', async () => {
    replayWith(async function* (matchId, since, size) {
      await simulator.bowlNext(); // seq 6: buffered (published after registration)...
      yield* original(matchId, since, size); // ...and also returned by the query
    });
    const client = await TestFeedClient.open(`${baseUrl}/ws?matchId=demo&since=2`);
    await client.waitFor((c) => c.seqs.length >= 4);
    await simulator.bowlNext();
    await client.waitFor((c) => c.seqs.length >= 5);
    expect(client.seqs).toEqual([3, 4, 5, 6, 7]);
    client.close();
  });

  it('many clients reconnecting with different since values while balls keep coming', async () => {
    const sinces = [0, 1, 2, 3, 4, 5];
    const clients = await Promise.all(
      sinces.map((since) => TestFeedClient.open(`${baseUrl}/ws?matchId=demo&since=${since}`)),
    );
    for (let i = 0; i < 5; i++) await simulator.bowlNext(); // races with the replays
    for (const [i, client] of clients.entries()) {
      const expected = Array.from({ length: 10 - sinces[i] }, (_, k) => sinces[i] + 1 + k);
      await client.waitFor((c) => c.seqs.length >= expected.length);
      expect(client.seqs).toEqual(expected);
      client.close();
    }
  });
});
