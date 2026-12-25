import type { AuthResponse } from '../api/types.ts'

export type Session = AuthResponse

export const SESSION_KEY = 'krikbuzz.session'

/** Minimal storage interface so tests can pass a fake. */
export interface KeyValueStore {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
  removeItem(key: string): void
}

/**
 * The JWT's `exp` claim, in ms. Reading it needs no secret: the payload is only
 * base64url-encoded. The server still verifies the signature on every request;
 * this only avoids showing "logged in" with a token that has expired.
 */
export function tokenExpiry(token: string): number | null {
  const payload = token.split('.')[1]
  if (!payload) return null
  try {
    const json = atob(payload.replace(/-/g, '+').replace(/_/g, '/'))
    const { exp } = JSON.parse(json) as { exp?: unknown }
    return typeof exp === 'number' ? exp * 1000 : null
  } catch {
    return null
  }
}

export function loadSession(store: KeyValueStore, now = Date.now()): Session | null {
  const raw = store.getItem(SESSION_KEY)
  if (!raw) return null
  try {
    const session = JSON.parse(raw) as Session
    const exp = tokenExpiry(session.token)
    if (!session.user?.name || exp === null || exp <= now) {
      store.removeItem(SESSION_KEY)
      return null
    }
    return session
  } catch {
    store.removeItem(SESSION_KEY)
    return null
  }
}

export function saveSession(store: KeyValueStore, session: Session | null): void {
  if (session) store.setItem(SESSION_KEY, JSON.stringify(session))
  else store.removeItem(SESSION_KEY)
}
