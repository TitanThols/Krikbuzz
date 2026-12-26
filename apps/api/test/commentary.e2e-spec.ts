import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { DataSource } from 'typeorm';
import { LLM_PROVIDER } from '../src/ai/llm-provider.js';
import { CommentaryService } from '../src/commentary/commentary.service.js';
import { Match } from '../src/matches/match.entity.js';
import { generateDemoMatch, initialState, seedForRun } from '../src/simulator/demo-script.js';
import { DEMO_MATCH_ID, SimulatorService } from '../src/simulator/simulator.service.js';
import { FakeLlm } from './helpers/fake-llm.js';
import { createTestApp, resetDatabase } from './helpers/test-app.js';
import { listen, TestFeedClient } from './helpers/ws-client.js';

describe('AI ball commentary (D-043)', () => {
  let app: INestApplication<App>;
  let db: DataSource;
  let simulator: SimulatorService;
  let commentary: CommentaryService;
  let wsBase: string;
  const llm = new FakeLlm();

  const rows = () =>
    db.query('SELECT seq, text, source FROM ball_commentary ORDER BY seq') as Promise<
      { seq: number; text: string; source: string }[]
    >;
  /** The model writes a line from the facts it was given, so it passes the grounding check. */
  const honest = () => {
    llm.respond = async (req) => {
      const facts = JSON.parse(req.input) as { bowler: string; striker: string };
      return `${facts.bowler} runs in to ${facts.striker}, what a contest!`;
    };
  };

  beforeAll(async () => {
    app = await createTestApp([], undefined, (b) => b.overrideProvider(LLM_PROVIDER).useValue(llm));
    db = app.get(DataSource);
    simulator = app.get(SimulatorService);
    commentary = app.get(CommentaryService);
    wsBase = await listen(app);
  });

  beforeEach(async () => {
    await commentary.idle();
    await resetDatabase(app);
    await simulator.ensureDemoMatch();
    llm.reset();
  });

  afterAll(async () => {
    await app.close();
  });

  it('broadcasts the ball first, then commentary as a separate message with the same seq', async () => {
    honest();
    const client = await TestFeedClient.open(`${wsBase}/ws?matchId=demo`);
    try {
      const ball = await simulator.bowlNext();
      await client.waitFor((c) => c.messages.some((m) => m.type === 'commentary'));
      expect(client.messages.map((m) => m.type)).toEqual(['ball', 'commentary']);
      expect(client.messages[1]).toEqual({
        type: 'commentary',
        matchId: 'demo',
        seq: ball.seq,
        text: `${ball.bowler} runs in to ${ball.striker}, what a contest!`,
        source: 'llm',
      });
    } finally {
      client.close();
    }
  });

  it('sends the model only the facts of that ball', async () => {
    honest();
    const ball = await simulator.bowlNext();
    await commentary.idle();
    const facts = JSON.parse(llm.calls[0].input) as Record<string, unknown>;
    expect(Object.keys(facts)).toEqual([
      'ball', 'event', 'bowler', 'striker', 'battingTeam', 'batterRuns', 'extraRuns', 'runs', 'wicket', 'score',
      'target', 'inningsComplete', 'matchComplete',
    ]);
    expect(facts.bowler).toBe(ball.bowler);
    expect(llm.calls[0].input).not.toContain(String(ball.ts));
  });

  it('stores whether each line came from the model or a template', async () => {
    honest();
    await simulator.bowlNext();
    await commentary.idle();
    llm.respond = async () => {
      throw new Error('provider down');
    };
    await simulator.bowlNext();
    await commentary.idle();
    expect((await rows()).map((r) => r.source)).toEqual(['llm', 'template']);
  });

  it.each([
    ['a number not in the facts', 'He brings up his 50 with that!'],
    ['a player not in the facts', 'Kohli would be proud of that.'],
    ['a second line', 'Good ball.\nGreat ball.'],
  ])('rejects a line with %s and uses a template', async (_, line) => {
    llm.respond = async () => line;
    await simulator.bowlNext();
    await commentary.idle();
    const [row] = await rows();
    expect(row.source).toBe('template');
    expect(row.text).not.toBe(line);
  });

  it('a hung model never delays the ball; commentary falls back after the timeout', async () => {
    llm.hang();
    const client = await TestFeedClient.open(`${wsBase}/ws?matchId=demo`);
    try {
      const started = Date.now();
      await simulator.bowlNext();
      await client.waitFor((c) => c.messages.some((m) => m.type === 'ball'));
      expect(Date.now() - started).toBeLessThan(250); // the model hangs for 300 ms
      expect(client.messages.some((m) => m.type === 'commentary')).toBe(false);

      await client.waitFor((c) => c.messages.some((m) => m.type === 'commentary'), 2000);
      expect(client.messages.find((m) => m.type === 'commentary')?.source).toBe('template');
    } finally {
      client.close();
    }
  });

  it('a later loop reuses cached lines: the same ball never costs a second model call', async () => {
    honest();
    for (let i = 0; i < 3; i += 1) await simulator.bowlNext();
    await commentary.idle();
    expect(llm.calls).toHaveLength(3);

    // Replay the same seed from the start, as the demo does every 8 runs.
    const script = generateDemoMatch(seedForRun(1));
    await db.getRepository(Match).update({ id: DEMO_MATCH_ID }, { nextDelivery: 0, state: initialState(script) });
    for (let i = 0; i < 3; i += 1) await simulator.bowlNext();
    await commentary.idle();

    expect(llm.calls).toHaveLength(3);
    const stored = await rows();
    expect(stored.map((r) => r.source)).toEqual(['llm', 'llm', 'llm', 'llm', 'llm', 'llm']);
    expect(stored.slice(3).map((r) => r.text)).toEqual(stored.slice(0, 3).map((r) => r.text));
  });

  it('without a model, every ball still gets a template line', async () => {
    const plain = await createTestApp([], undefined, (b) => b.overrideProvider(LLM_PROVIDER).useValue(null));
    try {
      await plain.get(SimulatorService).bowlNext();
      await plain.get(CommentaryService).idle();
      const [row] = await rows();
      expect(row.source).toBe('template');
    } finally {
      await plain.close();
    }
  });

  it('GET /api/matches/demo/commentary returns recent lines, oldest first', async () => {
    honest();
    for (let i = 0; i < 3; i += 1) await simulator.bowlNext();
    await commentary.idle();
    const res = await request(app.getHttpServer()).get('/api/matches/demo/commentary').expect(200);
    expect(res.body.commentary.map((c: { seq: number }) => c.seq)).toEqual([1, 2, 3]);
    await request(app.getHttpServer()).get('/api/matches/nope/commentary').expect(404);
  });
});
