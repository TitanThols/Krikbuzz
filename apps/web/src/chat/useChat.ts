import { useCallback, useEffect, useMemo, useState } from 'react'
import { ApiError, fetchChat, sendChat } from '../api/client.ts'
import type { ChatMessage } from '../api/types.ts'
import type { Session } from '../auth/session.ts'
import { mergeChat } from './chat-state.ts'

export type ChatSendState = { status: 'idle' } | { status: 'sending' } | { status: 'error'; message: string }

/** Chat history over HTTP, live messages from the match socket (`pushed`), and sending. */
export function useChat(matchId: string, session: Session | null, logOut: () => void, pushed: ChatMessage[]) {
  const [history, setHistory] = useState<ChatMessage[]>([])
  const [historyError, setHistoryError] = useState<string | null>(null)
  const [sent, setSent] = useState<ChatMessage[]>([])
  const [send, setSend] = useState<ChatSendState>({ status: 'idle' })

  useEffect(() => {
    const controller = new AbortController()
    fetchChat(matchId, controller.signal)
      .then((res) => setHistory(res.messages))
      .catch((err: unknown) => {
        if ((err as Error).name !== 'AbortError') setHistoryError('Could not load earlier messages.')
      })
    return () => controller.abort()
  }, [matchId])

  const messages = useMemo(() => mergeChat(history, pushed, sent), [history, pushed, sent])

  const post = useCallback(
    async (text: string): Promise<boolean> => {
      if (!session) return false
      setSend({ status: 'sending' })
      try {
        const { message } = await sendChat(matchId, session.token, text)
        setSent((list) => [...list, message])
        setSend({ status: 'idle' })
        return true
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) {
          logOut()
          setSend({ status: 'error', message: 'Your session expired. Log in again to chat.' })
        } else {
          // 422 (blocked) and 429 (too fast) carry a message meant for the fan.
          setSend({ status: 'error', message: err instanceof Error ? err.message : 'Could not send.' })
        }
        return false
      }
    },
    [matchId, session, logOut],
  )

  return { messages, historyError, send, post }
}
