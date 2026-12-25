import { describe, expect, it } from 'vitest'
import type { BallMessage, InningsState, MatchSnapshot } from '../api/types.ts'
import { targetOver } from './target-over.ts'

const ball = (fields: Partial<BallMessage>) =>
  ({ innings: 1, over: 0, overComplete: false, inningsComplete: false, matchComplete: false, ...fields }) as BallMessage

const snapshot = (phase: MatchSnapshot['phase'], inn?: Partial<InningsState>) =>
  ({
    phase,
    state: { config: { maxOvers: 20 }, innings: inn ? [{ number: 1, legalBalls: 0, currentBowler: null, ...inn }] : [] },
  }) as MatchSnapshot

describe('targetOver', () => {
  it('is the next over while one is being bowled, and after it ends', () => {
    expect(targetOver(ball({ over: 3 }), null)).toEqual({ innings: 1, over: 4, nextRun: false })
    expect(targetOver(ball({ over: 3, overComplete: true }), null)).toEqual({ innings: 1, over: 4, nextRun: false })
  })

  it('is nothing during the last over of an innings', () => {
    expect(targetOver(ball({ over: 19 }), null)).toBeNull()
  })

  it('moves to innings 2 at the break, and to the next run when the match ends', () => {
    expect(targetOver(ball({ over: 12, inningsComplete: true }), null)).toEqual({ innings: 2, over: 0, nextRun: false })
    expect(targetOver(ball({ innings: 2, inningsComplete: true, matchComplete: true }), null)).toEqual({
      innings: 1,
      over: 0,
      nextRun: true,
    })
  })

  it('falls back to the snapshot when no ball has arrived yet', () => {
    expect(targetOver(null, snapshot('in_progress'))).toEqual({ innings: 1, over: 0, nextRun: false })
    expect(targetOver(null, snapshot('in_progress', { legalBalls: 8, currentBowler: 'X' }))).toEqual({
      innings: 1,
      over: 2,
      nextRun: false,
    })
    expect(targetOver(null, snapshot('in_progress', { legalBalls: 12, currentBowler: null }))).toEqual({
      innings: 1,
      over: 2,
      nextRun: false,
    })
    expect(targetOver(null, snapshot('innings_break'))?.innings).toBe(2)
    expect(targetOver(null, snapshot('complete'))?.nextRun).toBe(true)
  })
})
