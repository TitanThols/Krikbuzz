import { describe, expect, it } from 'vitest'
import type { ChatMessage } from '../api/types.ts'
import { addChat, isChatMessage, MAX_CHAT, mergeChat } from './chat-state.ts'

const msg = (id: string, ts: number): ChatMessage => ({
  type: 'chat',
  id,
  matchId: 'demo',
  user: { id: 'u', name: 'Asha' },
  text: `m${id}`,
  ts,
})

describe('chat state', () => {
  it('merges history, pushes and own sends once each, oldest first', () => {
    const merged = mergeChat([msg('a', 1), msg('b', 2)], [msg('b', 2), msg('c', 3)], [msg('c', 3)])
    expect(merged.map((m) => m.id)).toEqual(['a', 'b', 'c'])
  })

  it('keeps only the latest messages', () => {
    const many = Array.from({ length: MAX_CHAT + 10 }, (_, i) => msg(String(i), i))
    const merged = mergeChat(many)
    expect(merged).toHaveLength(MAX_CHAT)
    expect(merged[0].id).toBe('10')
  })

  it('addChat ignores a message it already has', () => {
    const list = addChat([], msg('a', 1))
    expect(addChat(list, msg('a', 1))).toBe(list)
    expect(addChat(list, msg('b', 2))).toHaveLength(2)
  })

  it('recognises only well-formed chat events', () => {
    expect(isChatMessage({ ...msg('a', 1) })).toBe(true)
    expect(isChatMessage({ type: 'chat', id: 'x' })).toBe(false)
    expect(isChatMessage({ type: 'leaderboard', leaderboard: [] })).toBe(false)
  })
})
