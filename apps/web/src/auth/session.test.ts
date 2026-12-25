import { describe, expect, it } from 'vitest'
import { loadSession, saveSession, SESSION_KEY, tokenExpiry } from './session.ts'

class MemoryStore {
  readonly data = new Map<string, string>()
  getItem = (k: string) => this.data.get(k) ?? null
  setItem = (k: string, v: string) => void this.data.set(k, v)
  removeItem = (k: string) => void this.data.delete(k)
}

const jwt = (payload: object) => `h.${btoa(JSON.stringify(payload)).replace(/=+$/, '')}.sig`
const user = { id: 'u1', email: 'a@example.com', name: 'Asha', role: 'fan' as const }

describe('session', () => {
  it('reads exp from the token', () => {
    expect(tokenExpiry(jwt({ exp: 100 }))).toBe(100_000)
    expect(tokenExpiry('garbage')).toBeNull()
  })

  it('round-trips a valid session', () => {
    const store = new MemoryStore()
    const session = { token: jwt({ exp: 2000 }), user }
    saveSession(store, session)
    expect(loadSession(store, 1_000_000)).toEqual(session)
  })

  it('drops an expired or corrupt session', () => {
    const store = new MemoryStore()
    saveSession(store, { token: jwt({ exp: 1 }), user })
    expect(loadSession(store, 5000)).toBeNull()
    expect(store.data.has(SESSION_KEY)).toBe(false)

    store.setItem(SESSION_KEY, '{not json')
    expect(loadSession(store)).toBeNull()
  })

  it('logs out by removing it', () => {
    const store = new MemoryStore()
    saveSession(store, { token: jwt({ exp: 2000 }), user })
    saveSession(store, null)
    expect(store.data.size).toBe(0)
  })
})
