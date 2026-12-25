import type { BallMessage } from '../api/types.ts'

/** How many recent balls the page keeps in memory (the feed shows fewer). */
export const MAX_BALLS = 120

export interface FeedState {
  /** Highest seq received. Sent as `since` when reconnecting. */
  lastSeq: number | null
  /** Oldest first. */
  balls: BallMessage[]
}

export const emptyFeed: FeedState = { lastSeq: null, balls: [] }

/**
 * Adds a ball unless we already have it. The server never sends duplicates or
 * goes backwards on one connection, but around a reconnect the browser must
 * not trust that: anything at or below lastSeq is ignored.
 */
export function addBall(state: FeedState, ball: BallMessage): FeedState {
  if (state.lastSeq !== null && ball.seq <= state.lastSeq) return state
  const balls = [...state.balls, ball]
  return { lastSeq: ball.seq, balls: balls.length > MAX_BALLS ? balls.slice(-MAX_BALLS) : balls }
}

/** "16.3". A wide or no-ball takes the number of the ball that is still to come. */
export function ballLabel(ball: BallMessage): string {
  return `${ball.over}.${ball.legal ? ball.ball : ball.ball + 1}`
}

/** Short scorebook mark: • 1 4 6 W 1wd nb 2lb … */
export function ballMark(ball: BallMessage): string {
  if (ball.wicket) return 'W'
  switch (ball.extra) {
    case 'wide':
      return `${ball.extraRuns > 1 ? ball.extraRuns : ''}wd`
    case 'noball':
      return ball.batterRuns > 0 ? `${ball.batterRuns}+nb` : 'nb'
    case 'bye':
      return `${ball.extraRuns}b`
    case 'legbye':
      return `${ball.extraRuns}lb`
    default:
      return ball.batterRuns === 0 ? '•' : String(ball.batterRuns)
  }
}

export function ballTone(ball: BallMessage): 'wicket' | 'boundary' | 'extra' | 'plain' {
  if (ball.wicket) return 'wicket'
  if (ball.batterRuns === 4 || ball.batterRuns === 6) return 'boundary'
  return ball.extra ? 'extra' : 'plain'
}

const DISMISSAL: Record<string, string> = {
  bowled: 'bowled',
  caught: 'caught',
  lbw: 'lbw',
  stumped: 'stumped',
  hitwicket: 'hit wicket',
  runout: 'run out',
}

/** One line of commentary-free description, e.g. "FOUR" or "OUT, caught: Ishaan Varkey". */
export function ballDescription(ball: BallMessage): string {
  if (ball.wicket) return `OUT, ${DISMISSAL[ball.wicket.kind]}: ${ball.wicket.playerOut}`
  if (ball.extra === 'wide') return ball.extraRuns > 1 ? `${ball.extraRuns} wides` : 'Wide'
  if (ball.extra === 'noball') return ball.batterRuns > 0 ? `No-ball, ${ball.batterRuns} off the bat` : 'No-ball'
  if (ball.extra === 'bye') return `${ball.extraRuns} bye${ball.extraRuns > 1 ? 's' : ''}`
  if (ball.extra === 'legbye') return `${ball.extraRuns} leg bye${ball.extraRuns > 1 ? 's' : ''}`
  if (ball.batterRuns === 4) return 'FOUR'
  if (ball.batterRuns === 6) return 'SIX'
  if (ball.batterRuns === 0) return 'No run'
  return `${ball.batterRuns} run${ball.batterRuns > 1 ? 's' : ''}`
}

/** Balls of the over the newest ball belongs to (oldest first). */
export function currentOver(balls: BallMessage[]): BallMessage[] {
  const last = balls.at(-1)
  if (!last) return []
  return balls.filter((b) => b.run === last.run && b.innings === last.innings && b.over === last.over)
}

/**
 * What screen readers hear: wickets and the ends of overs, innings and the
 * match. Not every ball: that would be a constant stream of noise.
 */
export function announcement(ball: BallMessage, teamName: string): string | null {
  const score = `${teamName} ${ball.score.runs} for ${ball.score.wickets}`
  const parts: string[] = []
  if (ball.wicket) parts.push(`Wicket! ${ball.wicket.playerOut} ${DISMISSAL[ball.wicket.kind]}.`)
  if (ball.matchComplete) parts.push('The match is over.')
  else if (ball.inningsComplete) parts.push('End of the innings.')
  else if (ball.overComplete) parts.push(`End of over ${ball.over + 1}.`)
  if (parts.length === 0) return null
  return `${parts.join(' ')} ${score} after ${ball.score.overs} overs.`
}
