import { useCallback, useState } from 'react'
import { ApiError, askQuestion } from '../api/client.ts'
import type { AskAnswer } from '../api/types.ts'
import type { Session } from '../auth/session.ts'

export interface AskExchange {
  id: number
  question: string
  answer: AskAnswer
}

export type AskState = { status: 'idle' } | { status: 'asking' } | { status: 'error'; message: string }

/** The last few questions and answers, newest first. */
export const MAX_EXCHANGES = 5

export function useAsk(matchId: string, session: Session | null, logOut: () => void) {
  const [exchanges, setExchanges] = useState<AskExchange[]>([])
  const [state, setState] = useState<AskState>({ status: 'idle' })

  const ask = useCallback(
    async (question: string): Promise<boolean> => {
      if (!session) return false
      setState({ status: 'asking' })
      try {
        const answer = await askQuestion(matchId, session.token, question)
        setExchanges((list) => [{ id: Date.now(), question, answer }, ...list].slice(0, MAX_EXCHANGES))
        setState({ status: 'idle' })
        return true
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) logOut()
        setState({ status: 'error', message: err instanceof Error ? err.message : 'Could not ask that.' })
        return false
      }
    },
    [matchId, session, logOut],
  )

  return { exchanges, state, ask }
}
