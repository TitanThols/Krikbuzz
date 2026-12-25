import {
  formatOvers,
  type ExtraType,
  type InningsState,
  type MatchState,
  type PlayerId,
  type WicketKind,
} from '../scoring/index.js';

export interface BatterLine {
  name: string;
  runs: number;
  balls: number;
}

export interface BowlerLine {
  name: string;
  /** "3.2" */
  overs: string;
  runs: number;
  wickets: number;
}

/**
 * Who is out there after this delivery, with their figures, so a client can
 * keep the scoreboard live without refetching the scorecard on every ball.
 * The server stays the only place that does cricket arithmetic.
 */
export interface Crease {
  /** Faces the next ball. null when the innings is over. */
  striker: BatterLine | null;
  nonStriker: BatterLine | null;
  /** The bowler of this delivery. */
  bowler: BowlerLine;
}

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
  crease: Crease;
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
    crease: {
      striker: inn.complete ? null : batterLine(inn, inn.striker),
      nonStriker: inn.complete ? null : batterLine(inn, inn.nonStriker),
      bowler: bowlerLine(inn, last.bowler),
    },
    ts,
  };
}

function batterLine(inn: InningsState, id: PlayerId | null): BatterLine | null {
  const b = id ? inn.batters[id] : undefined;
  return b ? { name: b.id, runs: b.runs, balls: b.balls } : null;
}

function bowlerLine(inn: InningsState, id: PlayerId): BowlerLine {
  const b = inn.bowlers[id];
  return { name: id, overs: formatOvers(b.legalBalls), runs: b.runsConceded, wickets: b.wickets };
}
