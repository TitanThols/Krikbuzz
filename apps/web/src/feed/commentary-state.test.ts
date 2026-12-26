import { describe, expect, it } from 'vitest'
import type { CommentaryMessage } from '../api/types.ts'
import { addCommentary, isCommentary, MAX_COMMENTARY } from './commentary-state.ts'

const line = (seq: number, source: 'llm' | 'template' = 'llm'): CommentaryMessage => ({
  type: 'commentary',
  matchId: 'demo',
  seq,
  text: `line ${seq}`,
  source,
})

describe('commentary state', () => {
  it('keys lines by ball seq, from pushes and loaded batches', () => {
    let state = addCommentary({}, [line(1), line(2)])
    state = addCommentary(state, line(3, 'template'))
    expect(state[3]).toEqual({ text: 'line 3', source: 'template' })
    expect(Object.keys(state)).toEqual(['1', '2', '3'])
  })

  it('keeps only the newest lines', () => {
    const state = addCommentary({}, Array.from({ length: MAX_COMMENTARY + 5 }, (_, i) => line(i + 1)))
    expect(Object.keys(state)).toHaveLength(MAX_COMMENTARY)
    expect(state[1]).toBeUndefined()
  })

  it('recognises only well-formed commentary events', () => {
    expect(isCommentary({ ...line(1) })).toBe(true)
    expect(isCommentary({ type: 'commentary', seq: '1', text: 'x', source: 'llm' })).toBe(false)
    expect(isCommentary({ type: 'chat', seq: 1, text: 'x', source: 'llm' })).toBe(false)
  })
})
