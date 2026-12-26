// Copies of the API's message shapes (D-002: no shared package). The server's
// contract tests guard the real contract; keep these in step with
// apps/api/src/matches/ball-message.ts and matches.service.ts.

export type ExtraType = 'wide' | 'noball' | 'bye' | 'legbye'
export type WicketKind = 'bowled' | 'caught' | 'lbw' | 'stumped' | 'hitwicket' | 'runout'

export interface BatterLine {
  name: string
  runs: number
  balls: number
}

export interface BowlerLine {
  name: string
  overs: string
  runs: number
  wickets: number
}

export interface BallMessage {
  type: 'ball'
  matchId: string
  seq: number
  run: number
  innings: 1 | 2
  /** Zero-based: over 16, ball 3 shows as "16.3". */
  over: number
  ball: number
  legal: boolean
  battingTeam: string
  striker: string
  bowler: string
  batterRuns: number
  extra: ExtraType | null
  extraRuns: number
  runs: number
  wicket: { kind: WicketKind; playerOut: string } | null
  score: { runs: number; wickets: number; overs: string; target: number | null }
  overComplete: boolean
  inningsComplete: boolean
  matchComplete: boolean
  /** Missing on balls stored before PR 7. */
  crease?: { striker: BatterLine | null; nonStriker: BatterLine | null; bowler: BowlerLine }
  ts: number
}

export interface TeamSummary {
  id: string
  name: string
  shortName: string
}

export type MatchResult =
  | { kind: 'won'; winner: string; by: 'runs' | 'wickets'; margin: number }
  | { kind: 'tie' }

interface BatterStats {
  id: string
  runs: number
  balls: number
  fours: number
  sixes: number
  dismissal: WicketKind | null
}

interface BowlerStats {
  id: string
  legalBalls: number
  runsConceded: number
  wickets: number
}

export interface InningsState {
  number: 1 | 2
  battingTeam: string
  bowlingTeam: string
  runs: number
  wickets: number
  legalBalls: number
  striker: string | null
  nonStriker: string | null
  currentBowler: string | null
  previousBowler: string | null
  batters: Record<string, BatterStats>
  bowlers: Record<string, BowlerStats>
  target: number | null
  complete: boolean
}

export interface MatchSnapshot {
  id: string
  name: string
  status: 'live'
  phase: 'in_progress' | 'innings_break' | 'complete'
  run: number
  lastSeq: number
  teams: [TeamSummary, TeamSummary]
  result: MatchResult | null
  state: { config: { maxOvers: number }; innings: InningsState[] }
}

// Fans, predictions and the leaderboard (apps/api/src/auth, src/predictions).

export interface PublicUser {
  id: string
  email: string
  name: string
  role: 'fan' | 'admin'
}

export interface AuthResponse {
  token: string
  user: PublicUser
}

export const PREDICTION_BUCKETS = ['0-5', '6-10', '11+'] as const
export type PredictionBucket = (typeof PREDICTION_BUCKETS)[number]

export interface Prediction {
  id: string
  matchId: string
  run: number
  innings: number
  /** Zero-based, like ball messages. Shown to fans as over + 1. */
  over: number
  bucket: PredictionBucket
  status: 'pending' | 'scored' | 'void'
  points: number | null
  overRuns: number | null
}

export interface LeaderboardEntry {
  rank: number
  userId: string
  name: string
  points: number
  predictions: number
  correct: number
}

export interface LeaderboardMessage {
  type: 'leaderboard'
  matchId: string
  afterSeq: number
  leaderboard: LeaderboardEntry[]
}

// Fan chat (apps/api/src/chat).

export const CHAT_MAX_LENGTH = 280

export interface ChatMessage {
  type: 'chat'
  id: string
  matchId: string
  user: { id: string; name: string }
  /** Plain text: always rendered as text, never as HTML. */
  text: string
  ts: number
}

// AI commentary and Ask the match (apps/api/src/commentary, src/ask).

export interface CommentaryMessage {
  type: 'commentary'
  matchId: string
  /** The seq of the ball this line describes. */
  seq: number
  text: string
  /** 'llm': written by the model and checked against the ball's facts; 'template': built from the facts. */
  source: 'llm' | 'template'
}

export const QUESTION_MAX_LENGTH = 200

export interface AskAnswer {
  answer: string
  query: { type: string }
  source: 'llm' | 'template'
}
