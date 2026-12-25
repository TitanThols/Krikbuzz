import { applyBall } from '../scoring/index.js';
import { current, dot, maidens, newMatch, nextBowler, play } from '../scoring/scoring.test-helpers.js';
import { checkPrediction } from './prediction-window.js';

describe('prediction window', () => {
  it('is open for any over of the current innings before it starts', () => {
    const state = newMatch();
    expect(checkPrediction(state, 1, 1, 0)).toEqual({ open: true, run: 1 });
    expect(checkPrediction(state, 1, 1, 19)).toEqual({ open: true, run: 1 });
  });

  it('closes an over at its first delivery', () => {
    const state = play(newMatch(), dot(nextBowler(newMatch())));
    expect(checkPrediction(state, 1, 1, 0)).toEqual({ open: false, reason: 'Over 0 has already started' });
    expect(checkPrediction(state, 1, 1, 1)).toEqual({ open: true, run: 1 });
  });

  it('counts a wide as the start of the over', () => {
    const bowler = nextBowler(newMatch());
    const state = play(newMatch(), { bowler, batterRuns: 0, extra: 'wide' });
    expect(current(state).legalBalls).toBe(0);
    expect(checkPrediction(state, 1, 1, 0).open).toBe(false);
  });

  it('keeps the next over open between overs, and closes finished ones', () => {
    const state = maidens(newMatch(), 1);
    expect(checkPrediction(state, 1, 1, 0).open).toBe(false);
    expect(checkPrediction(state, 1, 1, 1)).toEqual({ open: true, run: 1 });
  });

  it('only accepts the current innings', () => {
    const state = newMatch();
    expect(checkPrediction(state, 1, 2, 0)).toEqual({
      open: false,
      reason: 'Predictions are open only for the current innings',
    });
  });

  it('opens innings 2 at the innings break and closes innings 1', () => {
    const atBreak = maidens(newMatch(2), 2);
    expect(atBreak.status).toBe('innings_break');
    expect(checkPrediction(atBreak, 1, 2, 0)).toEqual({ open: true, run: 1 });
    expect(checkPrediction(atBreak, 1, 1, 1)).toEqual({ open: false, reason: 'Innings 1 is over' });
  });

  it('sends predictions to innings 1 of the next run once a run is complete', () => {
    let state = maidens(newMatch(1), 1); // innings 1: 1 over, 0 runs
    state = applyBall(state, { bowler: nextBowler(state), batterRuns: 1 }); // chase of 1 done
    expect(state.status).toBe('complete');
    expect(checkPrediction(state, 4, 1, 0)).toEqual({ open: true, run: 5 });
    expect(checkPrediction(state, 4, 2, 0).open).toBe(false);
  });

  it('rejects overs that do not exist', () => {
    expect(checkPrediction(newMatch(), 1, 1, 20)).toEqual({ open: false, reason: 'Over 20 does not exist' });
  });
});
