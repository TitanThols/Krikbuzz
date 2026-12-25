import { useCallback, useEffect, useState } from 'react'
import { fetchLeaderboard } from '../api/client.ts'
import type { LeaderboardEntry, LeaderboardMessage } from '../api/types.ts'

export type LeaderboardState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; entries: LeaderboardEntry[] }

/**
 * Loads the board once over HTTP; after that, every WebSocket push replaces it
 * (a push is always at least as new as the first load).
 */
export function useLeaderboard(matchId: string, pushed: LeaderboardMessage | null) {
  const [fetched, setFetched] = useState<LeaderboardState>({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    fetchLeaderboard(matchId, controller.signal)
      .then((res) => setFetched({ status: 'ready', entries: res.leaderboard }))
      .catch((err: unknown) => {
        if ((err as Error).name === 'AbortError') return
        setFetched({ status: 'error', message: (err as Error).message })
      })
    return () => controller.abort()
  }, [matchId, attempt])

  const retry = useCallback(() => {
    setFetched({ status: 'loading' })
    setAttempt((n) => n + 1)
  }, [])

  const state: LeaderboardState = pushed ? { status: 'ready', entries: pushed.leaderboard } : fetched
  return { state, retry }
}
