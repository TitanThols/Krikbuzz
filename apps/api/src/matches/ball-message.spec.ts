import { play, newMatch } from '../scoring/scoring.test-helpers.js';
import { buildBallMessage } from './ball-message.js';

describe('buildBallMessage', () => {
  it('describes the delivery with zero-based over and legal-ball count', () => {
    const state = play(newMatch(), { bowler: 'a11', batterRuns: 0 }, { bowler: 'a11', batterRuns: 4 });
    const msg = buildBallMessage('demo', 7, 1, state, 123);
    expect(msg).toMatchObject({
      type: 'ball',
      matchId: 'demo',
      seq: 7,
      run: 1,
      innings: 1,
      over: 0,
      ball: 2,
      batterRuns: 4,
      runs: 4,
      score: { runs: 4, wickets: 0, overs: '0.2', target: null },
      ts: 123,
    });
  });

  it('includes live figures for the batters at the crease and the bowler', () => {
    // h1 hits 4 then takes a single: strike moves to h2.
    const state = play(newMatch(), { bowler: 'a11', batterRuns: 4 }, { bowler: 'a11', batterRuns: 1 });
    expect(buildBallMessage('demo', 2, 1, state, 0).crease).toEqual({
      striker: { name: 'h2', runs: 0, balls: 0 },
      nonStriker: { name: 'h1', runs: 5, balls: 2 },
      bowler: { name: 'a11', overs: '0.2', runs: 5, wickets: 0 },
    });
  });

  it('has no batters at the crease once the innings is over', () => {
    let state = newMatch(1);
    for (let i = 0; i < 6; i++) state = play(state, { bowler: 'a11', batterRuns: 0 });
    const msg = buildBallMessage('demo', 6, 1, state, 0);
    expect(msg.inningsComplete).toBe(true);
    expect(msg.crease.striker).toBeNull();
    expect(msg.crease.bowler).toEqual({ name: 'a11', overs: '1.0', runs: 0, wickets: 0 });
  });
});
