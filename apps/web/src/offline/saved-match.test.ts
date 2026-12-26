import { describe, expect, it } from 'vitest'
import type { BallMessage, MatchSnapshot } from '../api/types.ts'
import { loadSavedMatch, SAVED_BALLS, saveMatch } from './saved-match.ts'

class MemoryStorage {
  data = new Map<string, string>()
  getItem = (k: string) => this.data.get(k) ?? null
  setItem = (k: string, v: string) => void this.data.set(k, v)
}

const snapshot = { id: 'demo', lastSeq: 40, state: { config: { maxOvers: 20 }, innings: [] } } as unknown as MatchSnapshot
const balls = Array.from({ length: 50 }, (_, i) => ({ type: 'ball', seq: i + 1 }) as BallMessage)

describe('saved match (offline scorecard)', () => {
  it('round-trips the snapshot and keeps only the newest balls', () => {
    const storage = new MemoryStorage()
    saveMatch('demo', snapshot, balls, 1234, storage)
    const saved = loadSavedMatch('demo', storage)
    expect(saved?.savedAt).toBe(1234)
    expect(saved?.snapshot).toEqual(snapshot)
    expect(saved?.balls).toHaveLength(SAVED_BALLS)
    expect(saved?.balls.at(-1)?.seq).toBe(50)
  })

  it('returns null when nothing was saved, or the data is broken or for another match', () => {
    const storage = new MemoryStorage()
    expect(loadSavedMatch('demo', storage)).toBeNull()
    storage.setItem('krikbuzz.saved.demo', '{not json')
    expect(loadSavedMatch('demo', storage)).toBeNull()
    storage.setItem('krikbuzz.saved.demo', JSON.stringify({ savedAt: 1, snapshot: { id: 'other' }, balls: [] }))
    expect(loadSavedMatch('demo', storage)).toBeNull()
  })

  it('never throws when storage is full or disabled', () => {
    const full = { getItem: () => null, setItem: () => { throw new Error('QuotaExceededError') } }
    expect(() => saveMatch('demo', snapshot, balls, 1, full)).not.toThrow()
  })
})
