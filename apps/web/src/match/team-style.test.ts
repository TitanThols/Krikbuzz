import { describe, expect, it } from 'vitest'
import { TEAM_COLOURS, teamColour } from './team-style.ts'

describe('team colours', () => {
  it('is stable for a team', () => {
    expect(teamColour('MRM')).toBe(teamColour('MRM'))
    expect(TEAM_COLOURS).toContain(teamColour('DSD'))
  })

  it('never gives the opponent the same colour', () => {
    for (const [a, b] of [['MRM', 'DSD'], ['A', 'G'], ['x', 'x']]) {
      expect(teamColour(b, a)).not.toBe(teamColour(a))
    }
  })
})
