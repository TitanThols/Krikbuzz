import { describe, expect, it } from 'vitest'
import type { BallMessage } from '../api/types.ts'
import { addBall, announcement, ballLabel, ballMark, currentOver, emptyFeed, MAX_BALLS } from './feed-state.ts'

const ball = (seq: number, extra: Partial<BallMessage> = {}): BallMessage =>
  ({
    type: 'ball',
    seq,
    run: 1,
    innings: 1,
    over: 0,
    ball: 1,
    legal: true,
    batterRuns: 0,
    extra: null,
    extraRuns: 0,
    wicket: null,
    score: { runs: 10, wickets: 1, overs: '0.1', target: null },
    overComplete: false,
    inningsComplete: false,
    matchComplete: false,
    ...extra,
  }) as BallMessage

describe('feed state', () => {
  it('appends balls and remembers the last seq', () => {
    const state = [1, 2, 3].reduce((s, seq) => addBall(s, ball(seq)), emptyFeed)
    expect(state.balls.map((b) => b.seq)).toEqual([1, 2, 3])
    expect(state.lastSeq).toBe(3)
  })

  it('ignores duplicate and older seqs', () => {
    const state = [1, 2, 2, 1, 3, 3].reduce((s, seq) => addBall(s, ball(seq)), emptyFeed)
    expect(state.balls.map((b) => b.seq)).toEqual([1, 2, 3])
  })

  it('keeps only the most recent balls in memory', () => {
    let state = emptyFeed
    for (let seq = 1; seq <= MAX_BALLS + 10; seq++) state = addBall(state, ball(seq))
    expect(state.balls).toHaveLength(MAX_BALLS)
    expect(state.balls[0].seq).toBe(11)
  })
})

describe('ball formatting', () => {
  it('labels a wide with the number of the ball still to come', () => {
    expect(ballLabel(ball(1, { over: 16, ball: 2, legal: true }))).toBe('16.2')
    expect(ballLabel(ball(2, { over: 16, ball: 2, legal: false, extra: 'wide' }))).toBe('16.3')
  })

  it.each([
    [{ batterRuns: 0 }, '•'],
    [{ batterRuns: 4 }, '4'],
    [{ wicket: { kind: 'bowled', playerOut: 'X' } }, 'W'],
    [{ extra: 'wide', extraRuns: 1, legal: false }, 'wd'],
    [{ extra: 'wide', extraRuns: 5, legal: false }, '5wd'],
    [{ extra: 'noball', batterRuns: 4, legal: false }, '4+nb'],
    [{ extra: 'legbye', extraRuns: 1 }, '1lb'],
  ] as [Partial<BallMessage>, string][])('marks %j as %s', (fields, mark) => {
    expect(ballMark(ball(1, fields))).toBe(mark)
  })

  it('finds the balls of the current over', () => {
    const balls = [ball(1, { over: 3 }), ball(2, { over: 4 }), ball(3, { over: 4 })]
    expect(currentOver(balls).map((b) => b.seq)).toEqual([2, 3])
  })
})

describe('screen reader announcements', () => {
  it('announces wickets and the end of an over, not ordinary balls', () => {
    expect(announcement(ball(1), 'MRM')).toBeNull()
    expect(announcement(ball(2, { wicket: { kind: 'caught', playerOut: 'Dev Raghunath' } }), 'MRM')).toBe(
      'Wicket! Dev Raghunath caught. MRM 10 for 1 after 0.1 overs.',
    )
    expect(announcement(ball(3, { over: 5, overComplete: true }), 'MRM')).toMatch(/^End of over 6\./)
  })
})
