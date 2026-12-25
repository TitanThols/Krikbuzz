import { ConnectionBadge } from './components/ConnectionBadge.tsx'
import { Feed } from './components/Feed.tsx'
import { Scoreboard } from './components/Scoreboard.tsx'
import { announcement, currentOver } from './feed/feed-state.ts'
import { useMatch } from './match/useMatch.ts'

const MATCH_ID = 'demo'

function App() {
  const match = useMatch(MATCH_ID)
  const { snapshotState, view, balls } = match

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
      <header className="app-header">
        <h1 className="brand">
          Krikbuzz <span>Live</span>
        </h1>
        <ConnectionBadge status={match.status} />
      </header>
      <p className="sr-only" aria-live="polite" aria-atomic="true">
        {spoken}
      </p>
      <main className="layout">
        {snapshotState.status === 'loading' && (
          <section className="panel" aria-busy="true">
            <p className="panel-state">Loading the match…</p>
          </section>
        )}
        {snapshotState.status === 'error' && (
          <section className="panel" role="alert">
            <p className="panel-state error">{snapshotState.message}</p>
            <button type="button" onClick={match.reload}>
              Try again
            </button>
          </section>
        )}
        {view && (
          <>
            <Scoreboard view={view} thisOver={currentOver(balls)} />
            <Feed balls={balls} status={match.status} error={match.feedError} />
          </>
        )}
      </main>
    </>
  )
}

export default App
