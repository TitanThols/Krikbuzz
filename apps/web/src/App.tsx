import { useAsk } from './ask/useAsk.ts'
import { useChat } from './chat/useChat.ts'
import { AskPanel } from './components/AskPanel.tsx'
import { ChatPanel } from './components/ChatPanel.tsx'
import { ConnectionBadge } from './components/ConnectionBadge.tsx'
import { Feed } from './components/Feed.tsx'
import { Leaderboard } from './components/Leaderboard.tsx'
import { PredictionPanel } from './components/PredictionPanel.tsx'
import { Scoreboard } from './components/Scoreboard.tsx'
import { announcement, currentOver } from './feed/feed-state.ts'
import { useSession } from './auth/useSession.ts'
import { useMatch } from './match/useMatch.ts'
import { targetOver } from './predictions/target-over.ts'
import { useLeaderboard } from './predictions/useLeaderboard.ts'
import { usePredictions } from './predictions/usePredictions.ts'

const MATCH_ID = 'demo'

function App() {
  const match = useMatch(MATCH_ID)
  const { snapshotState, view, balls } = match
  const { session, setSession, logOut } = useSession()
  const board = useLeaderboard(MATCH_ID, match.leaderboard)
  const predictions = usePredictions(MATCH_ID, session, logOut, match.leaderboard?.afterSeq ?? 0)
  const chat = useChat(MATCH_ID, session, logOut, match.chat)
  const ask = useAsk(MATCH_ID, session, logOut)
  const snapshot = snapshotState.status === 'ready' ? snapshotState.snapshot : null
  const latest = balls.length > 0 ? balls[balls.length - 1] : null
  const target = targetOver(latest, snapshot)

  // Screen readers hear wickets and over endings only (aria-live below): the
  // newest such ball that arrived live, not one replayed on page load.
  let spoken = ''
  for (let i = balls.length - 1; i >= 0 && view && balls[i].seq > match.announceAfterSeq; i--) {
    const ball = balls[i]
    const team = view.batting.id === ball.battingTeam ? view.batting.name : view.bowling.name
    const text = announcement(ball, team)
    if (text) {
      spoken = text
      break
    }
  }

  return (
    <>
      <a className="skip-link" href="#main">
        Skip to the match
      </a>
      <header className="app-header">
        <h1 className="brand">
          Krikbuzz <span>Live</span>
        </h1>
        <div className="header-end">
          {session && (
            <p className="whoami">
              <span className="sr-only">Logged in as </span>
              {session.user.name}
              <button type="button" className="link-button" onClick={logOut}>
                Log out
              </button>
            </p>
          )}
          <ConnectionBadge status={match.status} />
        </div>
      </header>
      <p className="sr-only" aria-live="polite" aria-atomic="true">
        {spoken}
      </p>
      <main id="main" className="layout" tabIndex={-1}>
        {snapshotState.status === 'loading' && (
          <section className="panel" aria-busy="true">
            <p className="panel-state">Loading the match…</p>
          </section>
        )}
        {match.offlineSince !== null && (
          <section className="panel offline-banner" role="status">
            <p>
              You’re offline. This is the scorecard saved at{' '}
              <time dateTime={new Date(match.offlineSince).toISOString()}>
                {new Date(match.offlineSince).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
              </time>
              . It goes live again as soon as the connection is back.
            </p>
            <button type="button" onClick={match.reload}>
              Try again
            </button>
          </section>
        )}
        {snapshotState.status === 'error' && !view && (
          <section className="panel" role="alert">
            <p className="panel-state error">{snapshotState.message}</p>
            <button type="button" onClick={match.reload}>
              Try again
            </button>
          </section>
        )}
        {view && (
          <>
            <div className="column">
              <Scoreboard view={view} thisOver={currentOver(balls)} />
              <PredictionPanel
                session={session}
                onSession={setSession}
                target={target}
                run={latest?.run ?? snapshot?.run ?? 1}
                mine={predictions.mine}
                submit={predictions.submit}
                onPredict={predictions.predict}
              />
              <Leaderboard state={board.state} currentUserId={session?.user.id ?? null} onRetry={board.retry} />
              <AskPanel session={session} exchanges={ask.exchanges} state={ask.state} onAsk={ask.ask} />
            </div>
            <div className="column">
              <ChatPanel
                session={session}
                messages={chat.messages}
                historyError={chat.historyError}
                send={chat.send}
                onSend={chat.post}
              />
              <Feed balls={balls} status={match.status} error={match.feedError} commentary={match.commentary} />
            </div>
          </>
        )}
      </main>
    </>
  )
}

export default App
