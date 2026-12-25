import { describe, expect, it } from 'vitest'
import type { BallMessage, MatchSnapshot } from '../api/types.ts'
import { combine, fromSnapshot, requirement, runRate, withBall } from './score-view.ts'

const teams: MatchSnapshot['teams'] = [
  { id: 'MRM', name: 'Mangrove Monsoons', shortName: 'MRM' },
  { id: 'DSD', name: 'Deccan Sandpipers', shortName: 'DSD' },
]

const snapshot = (overrides: Partial<MatchSnapshot> = {}): MatchSnapshot => ({
  id: 'demo',
  name: 'demo',
  status: 'live',
  phase: 'in_progress',
  run: 2,
  lastSeq: 300,
  teams,
  result: null,
  state: {
    config: { maxOvers: 20 },
    innings: [
      {
        number: 1,
        battingTeam: 'MRM',
        bowlingTeam: 'DSD',
        runs: 40,
        wickets: 1,
        legalBalls: 33,
        striker: 'A',
        nonStriker: 'B',
        currentBowler: 'X',
        previousBowler: 'Y',
        batters: {
          A: { id: 'A', runs: 25, balls: 18, fours: 3, sixes: 1, dismissal: null },
          B: { id: 'B', runs: 10, balls: 12, fours: 1, sixes: 0, dismissal: null },
        },
        bowlers: { X: { id: 'X', legalBalls: 9, runsConceded: 14, wickets: 1 } },
        target: null,
        complete: false,
      },
    ],
  },
  ...overrides,
})

describe('score view', () => {
  it('builds the scoreboard from a snapshot', () => {
    const view = fromSnapshot(snapshot())
    expect(view).toMatchObject({
      innings: 1,
      batting: { id: 'MRM' },
      bowling: { id: 'DSD' },
      runs: 40,
      wickets: 1,
      overs: '5.3',
      striker: { name: 'A', runs: 25, balls: 18 },
      bowler: { name: 'X', overs: '1.3', runs: 14, wickets: 1 },
    })
  })

  it('computes run rate as runs / (legal balls / 6)', () => {
    expect(runRate(40, 33)).toBe('7.27')
    expect(runRate(0, 0)).toBe('–')
  })

  it('works out the chase requirement', () => {
    const view = { ...fromSnapshot(snapshot()), innings: 2 as const, target: 160, runs: 140, legalBalls: 99 }
    expect(requirement(view)).toEqual({ runs: 20, balls: 21 })
    expect(requirement(fromSnapshot(snapshot()))).toBeNull()
  })

  it('moves forward with a newer ball of the same run and innings', () => {
    const ball = {
      run: 2,
      innings: 1,
      score: { runs: 44, wickets: 1, overs: '5.4', target: null },
      crease: { striker: { name: 'A', runs: 29, balls: 19 }, nonStriker: null, bowler: { name: 'X', overs: '1.4', runs: 18, wickets: 1 } },
      inningsComplete: false,
      matchComplete: false,
    } as unknown as BallMessage
    const next = withBall(fromSnapshot(snapshot()), ball)
    expect(next).toMatchObject({ runs: 44, overs: '5.4', legalBalls: 34, striker: { runs: 29 } })
  })

  it('asks for a fresh snapshot when the innings or run changes', () => {
    const view = fromSnapshot(snapshot())
    expect(withBall(view, { run: 2, innings: 2 } as BallMessage)).toBeNull()
    expect(withBall(view, { run: 3, innings: 1 } as BallMessage)).toBeNull()
  })
  it('combines the snapshot with newer balls only, and flags a new innings as stale', () => {
    const at = (seq: number, runs: number, innings = 1) =>
      ({ seq, run: 2, innings, score: { runs, wickets: 1, overs: '5.4', target: null } }) as unknown as BallMessage
    const snap = snapshot()
    expect(combine(snap, [at(299, 1), at(300, 2), at(301, 44)])).toMatchObject({ view: { runs: 44 }, stale: false })
    expect(combine(snap, [at(301, 44), at(302, 0, 2)])).toMatchObject({ view: { runs: 44 }, stale: true })
  })
})
