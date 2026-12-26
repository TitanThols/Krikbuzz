import { checkGrounded } from '../ai/grounding.js';
import type { BallMessage } from '../matches/ball-message.js';
import { applyBall } from '../scoring/index.js';
import { buildBallMessage } from '../matches/ball-message.js';
import { DEMO_SEEDS, generateDemoMatch, initialState } from '../simulator/demo-script.js';
import { eventOf, factsFor, groundingFor, hashFacts } from './commentary-facts.js';
import { templateLine } from './commentary-template.js';

/** Every delivery of every demo seed, as ball messages. */
function allDemoBalls(): BallMessage[] {
  const balls: BallMessage[] = [];
  for (const seed of DEMO_SEEDS) {
    const script = generateDemoMatch(seed);
    let state = initialState(script);
    for (const delivery of script.deliveries) {
      state = applyBall(state, delivery);
      balls.push(buildBallMessage('demo', balls.length + 1, 1, state, 0));
    }
  }
  return balls;
}

describe('commentary facts and templates', () => {
  const balls = allDemoBalls();

  it('facts leave out seq, run and time, so a repeated delivery hashes the same', () => {
    const ball = balls[10];
    const again = { ...ball, seq: 9999, run: 7, ts: 123 };
    expect(hashFacts(factsFor(again))).toBe(hashFacts(factsFor(ball)));
    expect(JSON.stringify(factsFor(ball))).not.toMatch(/"seq"|"run"|"ts"/);
  });

  it('different deliveries of one match hash differently (no repeated line for back-to-back dots)', () => {
    for (let start = 0; start < balls.length; ) {
      const seed = balls.slice(start, start + 260);
      const end = seed.findIndex((b) => b.matchComplete) + 1;
      const match = seed.slice(0, end);
      expect(new Set(match.map((b) => hashFacts(factsFor(b)))).size).toBe(match.length);
      start += end;
    }
  });

  it('classifies events, wickets and extras first', () => {
    const kinds = new Set(balls.map(eventOf));
    expect(kinds).toEqual(new Set(['wicket', 'six', 'four', 'wide', 'noball', 'bye', 'legbye', 'runs', 'dot']));
  });

  it('every template line for all 1,936 demo deliveries passes the grounding check', () => {
    expect(balls).toHaveLength(1936);
    for (const ball of balls) {
      const facts = factsFor(ball);
      const line = templateLine(facts, hashFacts(facts));
      const result = checkGrounded(line, groundingFor(facts));
      expect(result, `${line}`).toEqual({ ok: true });
    }
  });
});
