import { formatOvers, type MatchState, type ExtraType, type WicketKind } from '../scoring/index.js';

/**
 * The ball message: sent over WebSocket and returned by GET /balls.
 * `type` and an increasing integer `seq` are required by the contract.
 * `over` is zero-based and `ball` counts legal balls in that over (D-004):
 * over 18, ball 3 displays as "18.3".
 */
export interface BallMessage {
  type: 'ball';
  matchId: string;
  seq: number;
  /** Demo loop number. */
  run: number;
  innings: 1 | 2;
  over: number;
  ball: number;
  legal: boolean;
  battingTeam: string;
  striker: string;
  bowler: string;
  batterRuns: number;
  extra: ExtraType | null;
  /** Extras on this delivery, including the wide/no-ball penalty. */
  extraRuns: number;
  /** Everything this delivery added to the total. */
  runs: number;
  wicket: { kind: WicketKind; playerOut: string } | null;
  /** Innings score after this delivery. */
  score: { runs: number; wickets: number; overs: string; target: number | null };
  overComplete: boolean;
  inningsComplete: boolean;
  matchComplete: boolean;
  /** Server time (ms since epoch) when the ball was created; used for latency checks. */
  ts: number;
}

/** Builds the message for the delivery just applied to `state` (pure). */
export function buildBallMessage(
  matchId: string,
  seq: number,
  run: number,
  state: MatchState,
  ts: number,
): BallMessage {
  const last = state.lastBall;
  if (!last) throw new Error('No ball has been applied to this state');
  const inn = state.innings[last.innings - 1];
  return {
    type: 'ball',
    matchId,
    seq,
    run,
    innings: last.innings,
    over: last.over,
    ball: last.ballInOver,
    legal: last.legal,
    battingTeam: inn.battingTeam,
    striker: last.striker,
    bowler: last.bowler,
    batterRuns: last.batterRuns,
    extra: last.extra,
    extraRuns: last.extraRuns,
    runs: last.totalRuns,
    wicket: last.wicket,
    score: { runs: inn.runs, wickets: inn.wickets, overs: formatOvers(inn.legalBalls), target: inn.target },
    overComplete: last.overComplete,
    inningsComplete: last.inningsComplete,
    matchComplete: last.matchComplete,
    ts,
  };
}
