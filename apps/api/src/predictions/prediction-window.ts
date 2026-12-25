import { BALLS_PER_OVER, type MatchState } from '../scoring/index.js';

export type WindowCheck = { open: true; run: number } | { open: false; reason: string };

/**
 * Can a fan still predict (innings, over)? Decided by the server from match
 * state alone (D-005): only overs of the current innings that have not started.
 * An over starts with its first delivery, a wide or no-ball included.
 *
 * - Between innings, the current innings is 2 (nothing bowled yet).
 * - When a run has just finished, the next tick starts run + 1 from scratch, so
 *   predictions go to innings 1 of the next run.
 */
export function checkPrediction(state: MatchState, run: number, innings: number, over: number): WindowCheck {
  const closed = (reason: string): WindowCheck => ({ open: false, reason });
  if (over < 0 || over >= state.config.maxOvers) return closed(`Over ${over} does not exist`);

  if (state.status === 'complete') {
    return innings === 1 ? { open: true, run: run + 1 } : closed('Predictions are open for innings 1 of the next run');
  }
  if (state.status === 'innings_break') {
    return innings === 2 ? { open: true, run } : closed('Innings 1 is over');
  }

  const inn = state.innings[state.innings.length - 1];
  if (innings < inn.number) return closed(`Innings ${innings} is over`);
  if (innings > inn.number) return closed('Predictions are open only for the current innings');

  const currentOver = Math.floor(inn.legalBalls / BALLS_PER_OVER);
  // currentBowler is set by the over's first delivery and cleared when it ends.
  const currentStarted = inn.currentBowler !== null;
  if (over < currentOver || (over === currentOver && currentStarted)) {
    return closed(`Over ${over} has already started`);
  }
  return { open: true, run };
}
