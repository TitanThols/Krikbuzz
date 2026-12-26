import type { INestApplication } from '@nestjs/common';
import type { App } from 'supertest/types.js';
import { RealtimeHub } from '../src/realtime/realtime-hub.js';
import { SimulatorService } from '../src/simulator/simulator.service.js';
import { createTestApp, resetDatabase } from './helpers/test-app.js';
import { listen, TestFeedClient } from './helpers/ws-client.js';

describe('WS /ws gateway (contract)', () => {
  let app: INestApplication<App>;
  let baseUrl: string;
  const clients: TestFeedClient[] = [];
  const open = async (query: string) => {
    const client = await TestFeedClient.open(`${baseUrl}/ws${query}`);
    clients.push(client);
    return client;
  };

  beforeAll(async () => {
    app = await createTestApp();
    baseUrl = await listen(app);
  });

  beforeEach(async () => {
    await resetDatabase(app);
    await app.get(SimulatorService).ensureDemoMatch();
  });

  afterEach(() => {
    for (const c of clients.splice(0)) c.close();
  });

  afterAll(async () => {
    await app.close();
  });

  it('accepts a plain WebSocket client without a token', async () => {
    const client = await open('?matchId=demo&since=0');
    const hub = app.get(RealtimeHub);
    await client.waitFor(() => hub.clientCount('demo') === 1);
    expect(client.closed).toBeNull();
  });

  it('forgets a client once it disconnects', async () => {
    const client = await open('?matchId=demo');
    const hub = app.get(RealtimeHub);
    await client.waitFor(() => hub.clientCount('demo') === 1);
    client.close();
    await client.waitFor(() => hub.clientCount('demo') === 0);
  });

  it.each([
    ['missing matchId', '?since=0', 'matchId is required'],
    ['negative since', '?matchId=demo&since=-1', 'since must be a non-negative integer'],
    ['non-numeric since', '?matchId=demo&since=abc', 'since must be a non-negative integer'],
    ['unknown match', '?matchId=nope&since=0', 'Unknown match: nope'],
  ])('rejects %s with an error message and close code 1008', async (_, query, message) => {
    const client = await open(query);
    const closed = await client.waitForClose();
    expect(closed.code).toBe(1008);
    expect(client.messages).toEqual([{ type: 'error', message }]);
  });

  describe('broadcasting', () => {
    it('pushes every new ball to every connected client, in order, as type "ball"', async () => {
      const hub = app.get(RealtimeHub);
      const a = await open('?matchId=demo');
      const b = await open('?matchId=demo');
      await a.waitFor(() => hub.clientCount('demo') === 2);

      const simulator = app.get(SimulatorService);
      for (let i = 0; i < 3; i++) await simulator.bowlNext();

      // The socket also carries other types (commentary, chat, leaderboard); balls are the ones with "type":"ball".
      const ballFrames = (c: typeof a) => c.raw.filter((r) => r.includes('"type":"ball"'));
      for (const client of [a, b]) {
        await client.waitFor((c) => c.seqs.length === 3);
        expect(client.seqs).toEqual([1, 2, 3]);
        const balls = client.messages.filter((m) => m.type === 'ball');
        expect(balls.every((m) => Number.isInteger(m.seq))).toBe(true);
      }
      expect(ballFrames(a)).toEqual(ballFrames(b)); // byte-identical: serialised once
    });
  });
});
