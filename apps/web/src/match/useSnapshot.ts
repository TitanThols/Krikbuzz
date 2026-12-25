import { useCallback, useEffect, useState } from 'react'
import { fetchSnapshot } from '../api/client.ts'
import type { MatchSnapshot } from '../api/types.ts'

export type SnapshotState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; snapshot: MatchSnapshot }

/** Loads the scorecard snapshot; `reload()` fetches it again (e.g. after an innings ends). */
export function useSnapshot(matchId: string) {
  const [state, setState] = useState<SnapshotState>({ status: 'loading' })
  const [version, setVersion] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    fetchSnapshot(matchId, controller.signal)
      .then((snapshot) => setState({ status: 'ready', snapshot }))
      .catch((err: unknown) => {
        if (controller.signal.aborted) return
        // Keep showing the last good snapshot if a refresh fails.
        setState((prev) =>
          prev.status === 'ready' ? prev : { status: 'error', message: (err as Error).message },
        )
      })
    return () => controller.abort()
  }, [matchId, version])

  const reload = useCallback(() => setVersion((v) => v + 1), [])
  return { state, reload }
}
