import { useCallback, useEffect, useState } from 'react'
import { ApiError, fetchMyPredictions, submitPrediction } from '../api/client.ts'
import type { Prediction, PredictionBucket } from '../api/types.ts'
import type { Session } from '../auth/session.ts'
import type { TargetOver } from './target-over.ts'

export type SubmitState = { status: 'idle' } | { status: 'sending' } | { status: 'error'; message: string }

/**
 * The fan's own predictions. Reloaded whenever the leaderboard is pushed
 * (`refreshKey`), because that is exactly when points change.
 */
export function usePredictions(matchId: string, session: Session | null, logOut: () => void, refreshKey: number) {
  const [mine, setMine] = useState<Prediction[]>([])
  const [submit, setSubmit] = useState<SubmitState>({ status: 'idle' })
  const token = session?.token ?? null

  useEffect(() => {
    if (!token) return
    const controller = new AbortController()
    fetchMyPredictions(matchId, token, controller.signal)
      .then((res) => setMine(res.predictions))
      .catch((err: unknown) => {
        if (err instanceof ApiError && err.status === 401) logOut()
        // Anything else: keep what we have; the next push retries.
      })
    return () => controller.abort()
  }, [matchId, token, logOut, refreshKey])

  const predict = useCallback(
    async (target: TargetOver, bucket: PredictionBucket) => {
      if (!token) return
      setSubmit({ status: 'sending' })
      try {
        const { prediction } = await submitPrediction(matchId, token, {
          innings: target.innings,
          over: target.over,
          bucket,
        })
        setMine((list) => [prediction, ...list.filter((p) => p.id !== prediction.id)])
        setSubmit({ status: 'idle' })
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) {
          logOut()
          setSubmit({ status: 'error', message: 'Your session expired. Log in again to predict.' })
          return
        }
        setSubmit({ status: 'error', message: err instanceof Error ? err.message : 'Something went wrong' })
      }
    },
    [matchId, token, logOut],
  )

  return { mine: token ? mine : [], submit, predict, clearError: () => setSubmit({ status: 'idle' }) }
}
