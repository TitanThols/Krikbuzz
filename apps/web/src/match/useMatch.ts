import { useEffect, useMemo, useReducer, useState } from 'react'
import type { BallMessage, ChatMessage, LeaderboardMessage } from '../api/types.ts'
import { addChat, isChatMessage } from '../chat/chat-state.ts'
import { fetchCommentary } from '../api/client.ts'
import { addCommentary, isCommentary } from '../feed/commentary-state.ts'
import { type ConnectionStatus, type FeedEvent, FeedConnection } from '../feed/connection.ts'
import { addBall, emptyFeed } from '../feed/feed-state.ts'
import { loadSavedMatch, saveMatch } from '../offline/saved-match.ts'
import { combine, type ScoreView } from './score-view.ts'
import { useSnapshot } from './useSnapshot.ts'

/** The feed opens with this many recent balls, not the whole history (D-009). */
export const RECENT_BALLS = 30

/**
 * The page's match data: the scorecard snapshot, live balls over WebSocket,
 * and a scoreboard view that combines the two.
 */
export function useMatch(matchId: string) {
  const { state: snapshotState, reload } = useSnapshot(matchId)
  const [feed, dispatch] = useReducer(addBall, emptyFeed)
  const [status, setStatus] = useState<ConnectionStatus>('connecting')
  const [feedError, setFeedError] = useState<string | null>(null)
  /** AI commentary by ball seq: the recent lines over HTTP, then pushes over the socket. */
  const [commentary, pushCommentary] = useReducer(addCommentary, {})
  /** Chat messages pushed over the socket since the page opened (history comes over HTTP). */
  const [chat, pushChat] = useReducer(addChat, [] as ChatMessage[])
  /** The newest leaderboard pushed over the socket (D-039). */
  const [leaderboard, setLeaderboard] = useState<LeaderboardMessage | null>(null)
  /** lastSeq of the first snapshot: where the feed starts and announcements begin. */
  const [initialSeq, setInitialSeq] = useState<number | null>(null)

  /** The scorecard saved on the last visit, read once: shown only if the snapshot can't be loaded. */
  const [saved] = useState(() => loadSavedMatch(matchId))

  const snapshot = snapshotState.status === 'ready' ? snapshotState.snapshot : null
  const offline = snapshotState.status === 'error' && saved ? saved : null
  // Record it once, during render (React's pattern for state derived from a prop change).
  if (snapshot && initialSeq === null) setInitialSeq(snapshot.lastSeq)

  // Connect once the first snapshot is in, replaying the last few balls.
  useEffect(() => {
    if (initialSeq === null) return
    const connection = new FeedConnection({
      matchId,
      since: Math.max(0, initialSeq - RECENT_BALLS),
      onBall: (ball: BallMessage) => dispatch(ball),
      onEvent: (event: FeedEvent) => {
        if (isCommentary(event)) {
          pushCommentary(event)
          return
        }
        if (isChatMessage(event)) {
          pushChat(event)
          return
        }
        if (event.type !== 'leaderboard' || !Array.isArray(event.leaderboard)) return
        const next = event as unknown as LeaderboardMessage
        // Keep the newest: after a reconnect an older copy must not win.
        setLeaderboard((prev) => (prev && prev.afterSeq >= next.afterSeq ? prev : next))
      },
      onStatus: setStatus,
      onError: setFeedError,
    })
    connection.start()
    return () => connection.stop()
  }, [matchId, initialSeq])

  // Lines for the balls replayed on load (missing commentary is fine: the feed just shows the ball).
  useEffect(() => {
    const controller = new AbortController()
    fetchCommentary(matchId, controller.signal)
      .then((res) => pushCommentary(res.commentary))
      .catch(() => {})
    return () => controller.abort()
  }, [matchId])

  // Keep the latest scorecard for offline visits (one small localStorage write per ball).
  useEffect(() => {
    if (snapshot && feed.balls.length > 0) saveMatch(matchId, snapshot, feed.balls)
  }, [matchId, snapshot, feed.balls])

  // While showing the saved scorecard, retry when the browser says it's back online, and every 15 s.
  useEffect(() => {
    if (!offline) return
    window.addEventListener('online', reload)
    const timer = setInterval(reload, 15_000)
    return () => {
      window.removeEventListener('online', reload)
      clearInterval(timer)
    }
  }, [offline, reload])

  const combined = useMemo(() => {
    if (snapshot) return combine(snapshot, feed.balls)
    if (offline) return combine(offline.snapshot, offline.balls)
    return null
  }, [snapshot, feed.balls, offline])
  const view: ScoreView | null = combined?.view ?? null
  const stale = combined?.stale ?? false

  useEffect(() => {
    if (stale) reload()
  }, [stale, feed.lastSeq, reload])

  return {
    snapshotState,
    reload,
    view,
    balls: snapshot ? feed.balls : (offline?.balls ?? []),
    status: offline ? ('offline' as const) : status,
    /** The full snapshot for the scorecard tab: live, or the saved copy while offline. */
    scorecard: snapshot ?? offline?.snapshot ?? null,
    /** When the saved scorecard on show was saved; null while live data is loading or shown. */
    offlineSince: offline?.savedAt ?? null,
    feedError,
    leaderboard,
    chat,
    commentary,
    /** Balls at or below this seq were replayed on load: don't announce them. */
    announceAfterSeq: initialSeq ?? Number.POSITIVE_INFINITY,
  }
}
