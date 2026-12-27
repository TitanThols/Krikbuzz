import type { LeaderboardState } from '../predictions/useLeaderboard.ts'
import { ArrowIcon, TrophyIcon } from './icons.tsx'

interface Props {
  state: LeaderboardState
  currentUserId: string | null
  onRetry: () => void
}

export function Leaderboard({ state, currentUserId, onRetry }: Props) {
  return (
    <section className="card leaderboard" aria-labelledby="board-title">
      <header className="card-head">
        <span className="icon-tile" aria-hidden="true">
          <TrophyIcon />
        </span>
        <div>
          <h2 id="board-title" className="card-title">
            Leaderboard
          </h2>
          <p className="card-sub">Top fans by prediction points, updated after every over.</p>
        </div>
      </header>
      {state.status === 'loading' && (
        <p className="panel-state" aria-busy="true">
          Loading the leaderboard…
        </p>
      )}
      {state.status === 'error' && (
        <div role="alert">
          <p className="panel-state error">{state.message}</p>
          <button type="button" onClick={onRetry}>
            Try again
          </button>
        </div>
      )}
      {state.status === 'ready' && state.entries.length === 0 && (
        <p className="panel-state">No points yet. Predict an over to get on the board.</p>
      )}
      {state.status === 'ready' && state.entries.length > 0 && (
        <table className="board">
          <caption className="sr-only">Top fans by prediction points, updated after every over</caption>
          <thead>
            <tr>
              <th scope="col">#</th>
              <th scope="col">Fan</th>
              <th scope="col" className="num">
                Points
              </th>
              <th scope="col" className="num">
                Hits
              </th>
            </tr>
          </thead>
          <tbody>
            {state.entries.map((e) => (
              <tr key={e.userId} className={e.userId === currentUserId ? 'me' : undefined}>
                <td className="num">{e.rank}</td>
                <td className="board-name">
                  {e.name}
                  {e.userId === currentUserId && <span className="sr-only"> (you)</span>}
                </td>
                <td className="num">{e.points}</td>
                <td className="num">
                  {e.correct}/{e.predictions}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  )
}

/** Sidebar card: the top three, and a way into the full table. */
export function TopFans({ state, currentUserId, onOpen }: { state: LeaderboardState; currentUserId: string | null; onOpen: () => void }) {
  const top = state.status === 'ready' ? state.entries.slice(0, 3) : []
  return (
    <section className="card top-fans" aria-labelledby="top-fans-title">
      <header className="card-head">
        <span className="icon-tile" aria-hidden="true">
          <TrophyIcon />
        </span>
        <div>
          <h2 id="top-fans-title" className="card-title">
            Top fans
          </h2>
          <p className="card-sub">This match, by prediction points.</p>
        </div>
      </header>
      {state.status === 'loading' && <p className="panel-state">Loading…</p>}
      {state.status === 'error' && <p className="panel-state error">{state.message}</p>}
      {state.status === 'ready' && top.length === 0 && <p className="panel-state">No points yet. Be the first.</p>}
      {top.length > 0 && (
        <ol className="top-list">
          {top.map((e) => (
            <li key={e.userId} className={e.userId === currentUserId ? 'me' : undefined}>
              <span className="top-rank">{e.rank}</span>
              <span className="top-name">
                {e.name}
                {e.userId === currentUserId && <span className="sr-only"> (you)</span>}
              </span>
              <span className="top-points">{e.points} pts</span>
            </li>
          ))}
        </ol>
      )}
      <button type="button" className="row-button" onClick={onOpen}>
        View full leaderboard <ArrowIcon />
      </button>
    </section>
  )
}
