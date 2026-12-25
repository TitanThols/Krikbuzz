import { applyBall } from '../scoring/index.js';
import { DEMO_SEEDS, generateDemoMatch, initialState, seedForRun } from './demo-script.js';
import { DEMO_TEAMS } from './demo-teams.js';

describe('demo match generator', () => {
  it('is deterministic: the same seed gives the same match', () => {
    expect(generateDemoMatch(DEMO_SEEDS[0])).toEqual(generateDemoMatch(DEMO_SEEDS[0]));
  });

  it('gives different matches for different seeds', () => {
    const a = generateDemoMatch(DEMO_SEEDS[0]).deliveries;
    const b = generateDemoMatch(DEMO_SEEDS[1]).deliveries;
    expect(a).not.toEqual(b);
  });

  it.each(DEMO_SEEDS)('seed %i replays into a complete, valid T20 match', (seed) => {
    const script = generateDemoMatch(seed);
    // Replaying through the real engine throws on any impossible delivery.
    const final = script.deliveries.reduce(applyBall, initialState(script));

    expect(final.status).toBe('complete');
    expect(final.result).not.toBeNull();
    expect(final.innings).toHaveLength(2);
    for (const inn of final.innings) {
      expect(inn.legalBalls).toBeLessThanOrEqual(120);
      for (const b of Object.values(inn.bowlers)) expect(b.legalBalls).toBeLessThanOrEqual(24);
    }
    // A demo loop should last minutes, not seconds or hours (at 2.5 s per ball).
    expect(script.deliveries.length).toBeGreaterThan(100);
    expect(script.deliveries.length).toBeLessThan(300);
  });

  it('cycles through the seed pool by run number, starting at run 1', () => {
    expect(seedForRun(1)).toBe(DEMO_SEEDS[0]);
    expect(seedForRun(DEMO_SEEDS.length)).toBe(DEMO_SEEDS[DEMO_SEEDS.length - 1]);
    expect(seedForRun(DEMO_SEEDS.length + 1)).toBe(DEMO_SEEDS[0]);
  });

  it('uses 22 distinct fictional players', () => {
    const players = DEMO_TEAMS.flatMap((t) => t.battingOrder);
    expect(new Set(players).size).toBe(22);
  });

  it('lets both teams bat first across the seed pool (seeded toss)', () => {
    const firstToBat = new Set(DEMO_SEEDS.map((s) => generateDemoMatch(s).teams[0].id));
    expect(firstToBat.size).toBe(2);
  });
});
