import { useCallback, useEffect, useState } from 'react'
import { type KeyValueStore, loadSession, type Session, SESSION_KEY, saveSession } from './session.ts'

/** localStorage, or a throwaway in-memory store where it's blocked (some private modes). */
function browserStore(): KeyValueStore {
  try {
    localStorage.getItem(SESSION_KEY)
    return localStorage
  } catch {
    const data = new Map<string, string>()
    return {
      getItem: (k) => data.get(k) ?? null,
      setItem: (k, v) => void data.set(k, v),
      removeItem: (k) => void data.delete(k),
    }
  }
}

const store = browserStore()

/**
 * The logged-in fan. The token lives in localStorage so a reload keeps you
 * logged in (D-040 explains the trade-off). Logging in or out in another tab
 * is picked up here too.
 */
export function useSession() {
  const [session, setSessionState] = useState<Session | null>(() => loadSession(store))

  const setSession = useCallback((next: Session | null) => {
    saveSession(store, next)
    setSessionState(next)
  }, [])
  const logOut = useCallback(() => setSession(null), [setSession])

  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === SESSION_KEY) setSessionState(loadSession(store))
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [])

  return { session, setSession, logOut }
}
