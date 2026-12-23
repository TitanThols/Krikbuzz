/**
 * Scoring engine types. Pure data: no framework or database types allowed here.
 */

export type PlayerId = string;
export type TeamId = string;

/** Wides and no-balls are not legal deliveries and carry a 1-run penalty. */
export type ExtraType = 'wide' | 'noball' | 'bye' | 'legbye';

export type WicketKind = 'bowled' | 'caught' | 'lbw' | 'stumped' | 'hitwicket' | 'runout';

/** One delivery, as the simulator (or a scorer) reports it. */
export interface BallInput {
  bowler: PlayerId;
  /** Runs off the bat, credited to the striker (0–6). Must be 0 for wides, byes and leg-byes. */
  batterRuns: number;
  extra?: ExtraType;
  /**
   * Runs from extras *excluding* the automatic 1-run wide/no-ball penalty:
   * byes or leg-byes run, runs run (or a boundary) off a wide, byes off a no-ball.
   */
  extraRuns?: number;
  wicket?: { kind: WicketKind; playerOut: PlayerId };
}

export interface TeamSetup {
  id: TeamId;
  /** All players in batting order; the first two open. Also the squad for bowling. */
  battingOrder: PlayerId[];
}

export interface MatchConfig {
  /** Legal overs per innings (20 for T20). */
  maxOvers: number;
  /** Overs one bowler may bowl in an innings (4 in T20). */
  maxOversPerBowler: number;
}

export interface BatterStats {
  id: PlayerId;
  runs: number;
  /** Balls faced: legal deliveries plus no-balls (wides are not "faced"). */
  balls: number;
  fours: number;
  sixes: number;
  dismissal: WicketKind | null;
}

export interface BowlerStats {
  id: PlayerId;
  legalBalls: number;
  /** Runs off the bat plus wides and no-balls. Byes and leg-byes are not charged to the bowler. */
  runsConceded: number;
  /** Run-outs are never credited to the bowler. */
  wickets: number;
  wides: number;
  noBalls: number;
}

export interface Extras {
  wides: number;
  noBalls: number;
  byes: number;
  legByes: number;
}

export type InningsEndReason = 'all_out' | 'overs_complete' | 'target_reached';

export interface InningsState {
  number: 1 | 2;
  battingTeam: TeamId;
  bowlingTeam: TeamId;
  runs: number;
  wickets: number;
  /** Only legal deliveries count towards overs. */
  legalBalls: number;
  extras: Extras;
  /** null once the innings is over and nobody is left to bat. */
  striker: PlayerId | null;
  nonStriker: PlayerId | null;
  /** Index into the batting order of the next batter to come in. */
  nextBatterIndex: number;
  /** Bowler of the over in progress; null between overs. */
  currentBowler: PlayerId | null;
  /** Bowler of the previous completed over (may not bowl the next one). */
  previousBowler: PlayerId | null;
  batters: Record<PlayerId, BatterStats>;
  bowlers: Record<PlayerId, BowlerStats>;
  /** Runs needed to win (second innings only). */
  target: number | null;
  complete: boolean;
  endReason: InningsEndReason | null;
}

export type MatchResult =
  | { kind: 'won'; winner: TeamId; by: 'runs' | 'wickets'; margin: number }
  | { kind: 'tie' };

export type MatchStatus = 'in_progress' | 'innings_break' | 'complete';

/** Summary of the delivery just applied: what a ball message needs. */
export interface BallOutcome {
  innings: 1 | 2;
  /** Zero-based over this delivery belongs to ("18.3" → over 18). */
  over: number;
  /** Legal balls bowled in this over after this delivery (1–6; unchanged by wides/no-balls). */
  ballInOver: number;
  legal: boolean;
  striker: PlayerId;
  bowler: PlayerId;
  batterRuns: number;
  extra: ExtraType | null;
  /** All runs from extras, including the wide/no-ball penalty. */
  extraRuns: number;
  /** Everything this delivery added to the total. */
  totalRuns: number;
  wicket: { kind: WicketKind; playerOut: PlayerId } | null;
  overComplete: boolean;
  inningsComplete: boolean;
  matchComplete: boolean;
}

export interface MatchState {
  config: MatchConfig;
  /** teams[0] bats first. */
  teams: [TeamSetup, TeamSetup];
  status: MatchStatus;
  innings: InningsState[];
  result: MatchResult | null;
  lastBall: BallOutcome | null;
}
